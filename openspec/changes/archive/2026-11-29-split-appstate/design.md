## Context

See proposal.md. The owner accepted the research recommendations (candidate 6):
- sub-objects like `app.jobs`;
- the app injected through Svelte context;
- the summary in `app.results`;
- publishing left in AppState for now;
- one commit per step;
- the bugs fixed test-first in the step that owns each one.

## Goals / Non-Goals

**Goals:**
- Each module owns its state and hides its timers and requests behind methods.
- Modules reach the rest of the app only through a small host interface given to their constructor, not the whole `AppState`.
- Fix bugs d, e and f.

**Non-Goals:**
- No change to what users see, to the server or to the saved files.
- Publishing, units and config stay in AppState. Units and config would be shallow modules; publishing may move into `PublishControl` later.
- `jobs` (`StepJob`) stays as it is.

## Decisions

### 1. Sub-objects with a host interface

```ts
class AppState {
  catalog = new Catalog({ api });
  results = new Results({ api, runId: () => this.runId, candidates: () => this.assignment.candidates });
  assignment = new Assignment({ api, host: this });   // host: AssignmentHost (runId, generation, busyExcept, hasAnalysis, invalidateFrom, catalog, source)
  newRun = new NewRun({ api, host: this });
}
```

- Components read `app.results.labels`, `app.assignment.turnMarks`, `app.catalog.runs`, `app.newRun.pre`.
- Each host interface is a `Pick` or a small interface, so module tests build a fake host.
- **Alternative:** forwarding getters on `AppState` (`get labels() { return this.results.labels }`). Rejected: it keeps the wide surface and hides where state lives.

### 2. `DebouncedSave`

```ts
new DebouncedSave<B>({ delay, send: (runId, body) => Promise<void>, onSent?, onError? })
schedule(runId, body)   // restarts the timer; the latest body wins
flush(): Promise<void>  // sends the pending body now (throws like send)
cancel()                // drops the pending body and the timer (fixes d, f)
get pending(): boolean
```

- The speakers save keeps "已儲存" only for the latest save (`onSent(latest)`).
- The corrections save swallows errors and counts the saves (`overridesSaved`), as today.

### 3. `invalidateFrom(stage)`

One method on AppState replaces `#forgetAfter`, the 6 copies of `resetAnalysis()` + `showResults = false`, and the 4 copies of the "has an analysis" test (`hasAnalysis`):
- it marks the later stages pending in the catalog overlay;
- it clears the results (and the analysis and summary job state) unless the stage is `analysis`;
- it clears the summary.

`resetAnalysis()` becomes `results.clear()`, and the jobs are reset by the session.

### 4. `getApp()`

`client/context.ts` has:
- `provideApp(app)`, called once in `src/routes/+layout.svelte`;
- `getApp()`, which returns the context's app, or the module singleton when no context was set (pages outside the layout, and the tests that do not care);
- `appContext(app)`, the `Map` that component tests pass to `mount`.

The tests that patched the singleton build their own `AppState` and pass it.

### 5. What moves where

| Module | Owns |
|---|---|
| `catalog` | `runs`, `collections`, `collection`; `loadRuns`, `deleteRun`, `pickCollection`, `openCollection`, `createCollection`, `renameCollection`, `deleteCollection`, `orderCollections`, `moveRun`, `localStage(runId, …)`, `patch(g)` |
| `results` | `sentences`, `groups`, `minChars`, `labels`, `overrides`, `edits`, `links`, `points`, `meta`, `partial`, `summary`, the derived views, `eff`, `setOverride`, `setEdit`, `flushCorrections`, `overridesSaved`, `apply(g)`, `clear()` |
| `assignment` | `rawCues`, `cues`, `candidates`, `moderator`, `segments`, `turnMarks`, `speakers`, `sections`, `warning`, `split`, `splitText`, `fixedSpeakers`, `saveStatus`, `saveError`, `editConfirm`, `suggesting`, `rediscovering`, `unknownMarks`; `analysisSpeakers`, `labelAt`, `canEdit`, `splitStatus`, `runSplit`, `edit`, `confirmEdit`, `cancelEdit`, `flushSave`, `setSections`, `setMark`, `removeMark`, `moveMark`, `suggest`, `cancelSuggest`, `rediscover`, `saveCandidate`, `moveCandidate`, `deleteCandidate`, `load(g)`, `clear()` |
| `newRun` | `url`, `newTitle`, `pre`, `status`, `error`, `finding`, `loading`; `start(url)`, `setUrl`, `find`, `rows`, `load`, `transcribe`, `loadSample` |

`reference` stays on AppState: step 1 of a saved run also uses it. `cands` and `who` stay on AppState as shared helpers (results, explore and the steps all use them); they read `assignment.candidates`. `source` (the transcript's video info) stays on AppState with the session; `assignment.load` clears the speaker state for a run without a transcript and `openRun` sets `source = null`.

## Risks / Trade-offs

- [A wide rename, about 400 `app.x` reads] → One step at a time, with `npm run check` after each to find every missed read, and all tests green before each commit.
- [Getters in a host object hide where reactivity comes from] → The host is the `AppState` itself, typed by a narrow interface.
