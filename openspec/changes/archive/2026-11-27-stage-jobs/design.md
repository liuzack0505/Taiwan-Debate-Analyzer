## Context

See proposal.md for the reasons. The current state:

- `runs.ts` writes each run under a per-run lock (`withLock`). `setStage(x, running)` refuses only when step x or a later step runs. `completeStage` checks nothing and resets every later step.
- `state.ts` keeps five job maps (`analysisJobs`, `summaryJobs`, `unitJobs`, `transcriptionJobs`, `speakerJobs`) on `globalThis`, so that a Vite reload in dev keeps running jobs.
- Four background jobs (`transcription.ts`, `units.ts`, `analysis.ts`, `summary-job.ts`) repeat this sequence: 409 when the map has the run → `setStage running` → new `AbortController` → `jobs.set` → `job().catch(fail).catch(logJobError).finally(jobs.delete)`, and a cancel that throws 404. Units and summary write with `updateStageFileWhileRunning` / `setStageWhileRunning`; analysis and transcription use the plain writes.
- Speaker work is tied to its request: the first discovery (`api/speakers`, through `recordStage`, marks the speaker step running) and the suggestions (`speakers/suggest`, mark nothing). Both register in `speakerJobs` only so that cancel and delete can stop them.
- The guards "another step is running" are written by hand in `assignment.save`, `units.ts:54-55`, `api/speakers` (sample PUT), `speakers/rediscover`, and the client. They read the run before the lock.

## Goals / Non-Goals

**Goals:**
- One place decides whether a stage change is allowed: the run store, inside the lock.
- One module owns the lifecycle of a stage job. Each step gives only its checks, its preparation and its work.
- A job cannot write to a run after its stage stopped running.

**Non-Goals:**
- No change to the client, the progress shape, the HTTP routes and bodies, or the worker pools inside the jobs.
- No new stage status, no new run file, no change to the saved file shapes.

## Decisions

### 1. The one-running-stage rule lives in the run store

Every stage-changing write in `runs.ts` (`setStage`, `completeStage`, `discardStageFile`) checks inside the lock: if some stage R of the run is `running` and the caller is not the job of R, refuse with `RunError(409, 「<step name>」進行中，請先取消)`. The step names come from one table (the zh-Hant names the UI uses).

The store learns who is calling through an optional `owner: StageName` argument. Only the stage-job module passes it. A write with `owner === R` is allowed, and that includes the running stage resetting later stages, as an analysis restart does with the summary.

Plain `updateStageFile` changes a result file but no stage status, so it does not check. Two kinds of write use it and stay allowed while a stage runs:
- the user's label overrides and edits on `analysis.json` (`overrides` route);
- a speaker save that changes only the turn kinds (`assignment.save`, the `sameSpeakers` path). The `analysis-runs` spec already says that is not a stage change, and no step reads the kinds.

The second one is a small relaxation: today a kinds-only save is refused while units or the summary run, and after this change it is allowed. A job never uses plain `updateStageFile` (decision 3).

*Alternative:* the check lives in the stage-job module. Rejected because the speaker save, the transcript PUT and the sample PUT are not jobs and would need to remember the check, and a check outside the lock races with a start.

### 2. `stage-jobs.ts`: one registry, one lifecycle

- **Registry.** There is one `Map<runId, { stage, abort }>` in `state.ts` (`stageJobs`) in place of the five maps. The key is the run, not (run, stage): with decision 1 a run can't have two jobs, so the (run, stage) key from the review is not needed. Speaker suggestions are the exception, because they mark no stage running, so they use a second small map `requestJobs` with the same entry shape. A new suggestion for the same run aborts the old one, as today. `cancelAll(run)` aborts both; `deleteRun` calls it.
- **Start order.** `startJob(run, stage, { prepare?, work, failText? })` does the following:
  1. Refuse with 409 if the registry has the run.
  2. `setStage(stage, running)`. The store refuses with 409 when another stage runs.
  3. Register.
  4. Run `prepare(job)`. If it throws, mark the stage failed, unregister and rethrow, so the request answers with the error.
  5. Start `work(job)` in the background, and return.

  The step's own 400/409 checks (mode, "finish the units first", fingerprint, unknown marks) stay in the step code before `startJob`, because only the step knows them.
- **End.**
  - When `work` resolves, the stage must be done: either `job.finish` was called, or the job stopped writing because its stage was reset.
  - When `work` throws, the module marks the stage failed while it still runs. The message is `已取消` when `job.signal.aborted`, otherwise `e.message`, and in both cases it passes through `failText` when given. The module logs non-cancel errors. Unregistering always happens in `finally`.
  - Cancel is decided only from `signal.aborted`. `SpeakerError('已取消')` and the `cancelled` flag are no longer read.
- **Request-bound form.** `runInRequest(run, stage, work)` is for the first speaker discovery. It does the same but awaits `work` and returns its result. `recordStage` moves into the module as this function. Suggestions use `trackRequest(run)`, which only registers and unregisters, for cancel and delete.

### 3. The job handle is the only way a job writes

`work` and `prepare` get `job = { signal, save(fn), progress(p), finish(data?, extra?), fail(message), discard(), reset(laterStage) }`. Each write calls the store with `owner: stage`. In the store, `owner` means "write only while this stage runs, otherwise do nothing and return null". This replaces `updateStageFileWhileRunning` and `setStageWhileRunning`, which are removed. `save` returns false when the stage no longer runs. The job then stops, as units and summary do today, or throws `JobStopped` (the analysis), which the module neither logs nor marks failed. Analysis and transcription lose their plain writes.

### 4. Live progress stays in the run store (changes grilling Q11)

During the review we planned to move the `live` map into the module. Reading `applyStage` shows why it should stay. `applyStage` sets `live` inside the lock *after* `run.json` says running, and deletes it after the result file and the done/failed status are written. `getRun` merges it (`withLive`). This makes "the result file exists before a poll sees not running" true by construction. If `live` moved into the module, setting and clearing it would happen outside the lock, which opens two windows: a poll that sees running before `run.json` does, and the reverse.

So `live` stays where the status is written. `job.progress(p)` calls `runs.setProgress`, and the job maps, not `live`, leave `state.ts`.

*Alternative:* the store calls a hook of the module from inside the lock. Rejected: it makes a cycle between the two modules for no gain.

### 5. What moves where

| Today | After |
|---|---|
| 5 job maps in `state.ts` | `stageJobs` + `requestJobs` |
| `speaker-jobs.ts` | removed; `trackRequest` / `cancelAll` in `stage-jobs.ts` |
| `cancelUnits`, `cancelAnalysis`, `cancelSummary`, `cancelTranscription`, `isAnalyzing` and the other `is…` functions | removed; `cancelJob(run, stage)` (404 when that stage has no job) and `runningJob(run)`; the cancel routes call `cancelJob` |
| `recordStage` in `runs.ts` | `runInRequest` in `stage-jobs.ts` |
| hand guards in `assignment.save`, `units.ts`, `api/speakers`, `rediscover` | removed; the store refuses |
| `progressOf` / `cancelled` copies | `cancelled` removed; `progressOf` stays per step (each phase shape differs) |

Rediscover is not registered as a request job; it never was, and its cancel would be new behaviour. The suggest and rediscover routes keep a pre-check before their paid model call: "is any stage running", one store read. That answers the spec scenario "refused before any request is sent". The store still enforces the rule at save time.

## Risks / Trade-offs

- [A path that was allowed by mistake now gets 409, and the client shows the server message] → This is the intended behaviour. The client already blocks these paths, so users should not see it in normal use. The e2e tests check that.
- [The `owner` argument is one more fact every store write must get right] → Only `stage-jobs.ts` passes it. A grep test fails when any other module passes `owner`.
- [Dev reload: `state.ts` fills missing maps on reload, so an old process state with `analysisJobs` keeps its running job in the old map until it ends] → It is dev only and short-lived. No compat code (AGENT.md); `state.test.ts` is updated to the new fields.
- [Analysis `continue`/`exchanges` now refused while units run] → This is the bug fix. Restart was already refused.

## Migration Plan

None. No file shape changes, and old runs open as before. Rollback is reverting the commit.
