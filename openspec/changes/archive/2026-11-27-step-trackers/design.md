## Context

See proposal.md for the reasons. The current shape of `AppState`:

- `syncUnits` (1 s), `syncAnalysis` (1.5 s) and `syncSummary` (1.5 s) follow the same steps:
  1. `GET /api/runs/:id/progress`.
  2. If the open run changed, stop.
  3. While `live.running && live.stage === X`: set the flags, `localStage(X, 'running')`, and keep a `setInterval`.
  4. Else `GET /api/runs/:id`. If the stage still reads `running` (the gap before there is progress in memory), keep polling.
  5. Else stop the timer, clear the flags, set the error from a failed status, apply the result (`unitsFile`, `applyAnalysis`, `summary`), patch `runs[].stages` and `loadRuns()`.
- `#watchTranscript` (1 s, `setTimeout`) is the same, except:
  - it compares `#loadToken`, not `runId`;
  - on a failure it shows a status message;
  - on done it calls `openRun(id, g, { watched: true })`.
- The start methods do some work around the request:
  - **units:** `flushSave` → POST → `#forgetAfter('units')` → local running → sync.
  - **analysis:** `flushSave` → POST → for `restart`, `resetAnalysis` + `showResults = false` + `#forgetAfter`; for `exchanges`, clear `links` and `points`; `stale = false` → sync.
  - **summary:** set `stepPick` → `flushSave` + `flushOverrides` → POST → for `restart`, `summary = null` → local running → sync.
- `openRun` starts a sync for each step whose stage reads `running`, and fills in the error of a failed step.
- The analysis progress text depends on the phase (`showAnalysisProgress`). The summary text is 「第 n / N 位候選人」, units shows a bar, and transcription shows its phases.

## Goals / Non-Goals

**Goals:**
- One tracker module whose small interface hides the polling, the stale-load checks, the "running but no progress yet" gap, the stage patching and the error.
- Components read one flag per step and one `app.busy`.
- The tracker is unit-tested with fake timers and a fake `api`.

**Non-Goals:**
- No change to the server, the routes or the texts the user reads, except the 1-second poll.
- Splitting the rest of AppState (candidate 6) is not part of this change.
- Speaker suggestions do not move to the tracker, because they are tied to their request and do not poll.

## Decisions

### 1. The tracker

```ts
class StepJob {
  running, progress, progressText, error           // $state, read by components
  watch(runId): void                               // start or continue polling a run
  start(body?): Promise<void>                      // units / analysis / summary only
  cancel(): Promise<void>
  stop(): void                                     // stop polling (run closed)
}
new StepJob({
  stage, api,
  isCurrent: (runId) => boolean,                   // runId === app.runId, or the load token for transcript
  setStage: (status, error?) => void,              // localStage
  describe?: (progress) => string,                 // progressText; default 「n / N」
  before?: (body) => Promise<void>,                // flushSave, flushOverrides, stepPick…
  after?: (body) => void,                          // resetAnalysis, clear links, summary = null…
  onDone: (g: FullRun, status) => Promise<void> | void,   // apply the result; transcript: openRun
  interval = 1000,
})
```

- `api` is passed in, so tests give a fake. The app passes the real `api` from `client/util.ts`.
- One `setTimeout` chain (not `setInterval`), so a slow request never overlaps the next poll.
- `watch(runId)` replaces any earlier watch of the same tracker. `stop()` is called for every tracker when a run is closed or another run opens; `AppState.#stopPolls` becomes `for (const j of jobs) j.stop()`.
- A failed step sets `error` from the stage error. The text prefix of each step is kept: for example, the analysis says 「分析中斷：…」 and the transcript shows its status message, through `onDone`.
- `start(body)` runs, in order: clear `error` → `before(body)` → POST `/api/runs/:id/<stage>` → `after(body)` → `setStage('running')` → `watch(runId)`. A failed request sets `error` and stops there.

*Alternative:* a generic `poll(fn)` helper that each step still calls. Rejected, because it would keep the flags and the stage patching in AppState, so they would still be duplicated.

### 2. One running flag; the stage follows it

The tracker calls `setStage('running')` while it sees the step running, and `setStage(done/failed)` from the loaded run when it ends. Components read `app.jobs.X.running` only, so `st?.status === 'running' || app.transcribing` becomes `app.jobs.transcript.running`. `openRun` calls `jobs.X.watch(id)` for each stage that reads `running`. For the other stages it sets `jobs.X.error` from a failed stage, so a failed step shows its reason as before.

### 3. `app.busy`

`app.busy` is a derived value: the label (`STEP_LABEL`) of the first running tracker, or 「講者與段落」 while speaker suggestions run (`split.state === 'running'` or `suggesting`), or null. It replaces:
- `app.svelte.ts:732-733` and `807-808`;
- `SourceStep:68`;
- `SpeakersStep:168`;
- `UnitsStep:55-58`.

The messages become 「「<step>」進行中，請先取消」, which matches the server's 409 text.

### 4. `StepProgress`

`<StepProgress job={app.jobs.units} cancelLabel="取消" bar />` shows `progressText` (or a bar when `bar` is set) and a cancel button that calls `job.cancel()`. It keeps the existing element ids through an `ids` prop, so the e2e selectors (`#cancel-summary`, `#summary-progress`, …) do not change. The start buttons stay in each step.

### 5. Removals

- `PolicySummary`: the `{#if editable}` controls and the error line, and the props `canStart`, `running`, `progress`, `error`, `failed`, `onStart` and `onCancel`. `editable` stays only if something else still uses it; otherwise it goes too. The title and the results stay.
- `scrollToResults`.
- From AppState: `analyzing`, `analysisProgress`, `analyzeError`, `unitsRunning`, `unitsProgress`, `unitsError`, `summaryRunning`, `summaryProgress`, `summaryError`, `transcribing`, the 4 poll handles, `syncAnalysis`, `syncUnits`, `syncSummary`, `#watchTranscript`, `stopAnalysisPoll`, `stopSummaryPoll`, `stopUnitsPoll`, `showAnalysisProgress` (it becomes the analysis tracker's `describe`), `cancelUnits`, `cancelAnalysis`, `cancelSummary` and `cancelTranscription`.
- `startUnits`, `startAnalysis` and `startSummary` become `app.jobs.X.start(...)`.

### 4b. What the apply changed

- **`SourceStep` does not use `StepProgress`.** Its progress text and its cancel button sit in different parts of the step card. It reads `app.jobs.transcript` directly.
- **`watch()` sets `running` at once.** It is only called for a step known to run, so the "not started" buttons never flash before the first poll answers.
- **`busyExcept('speakers')` is used where the speaker step checks itself** (speaker edits, 重新建議), so speaker suggestions do not block the speaker step's own edits.
- **`StepJob` also has `reset()`** (stop and clear), which `openRun`, `closeRun` and `resetAnalysis` use.

### 6. Poll every 1 second

Every tracker uses 1000 ms. The analysis and the summary used 1500 ms, and `AGENT.md` is updated.

## Risks / Trade-offs

- **[Behaviour drift in a 1,322-line state file]** → Each step moves in its own task with its own component tests, and the 70 e2e tests (transcription, units, analysis, summary, cancel, reload during a run) stay unchanged and must pass.
- **[`$state` inside a class used outside a component]** → AppState already does this (`app.svelte.ts` is a runes module). The tracker is a `.svelte.ts` class the same way.
- **[Tests that set old fields such as `app.analyzing = true`]** → They set `app.jobs.analysis.running = true` instead. `running` stays a plain writable `$state`, so the tests still work.

## Migration Plan

None. There is no stored data and no server change. Rollback is reverting the commit.
