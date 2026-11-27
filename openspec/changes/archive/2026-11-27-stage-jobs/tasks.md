## 1. The bugs as failing tests

- [x] 1.1 Add a test: start an analysis with a slow fake Jev, PUT changed speaker marks to the run, expect 409 naming 分析, and after the analysis finishes `analysis.json` holds labels and the speakers are unchanged. Verify it fails on the current code (the save is accepted).
- [x] 1.2 Add a test: start the unit step with a slow fake split, then POST an analysis in `continue` mode and in `exchanges` mode, expect 409 naming 切分單位. Verify it fails on the current code.

## 2. One running stage per run, in the run store

- [x] 2.1 Add the step-name table and the check inside the lock of `setStage`, `completeStage` and `discardStageFile` in `src/lib/server/runs.ts`: refuse with 409 「<step>」進行中，請先取消 when another stage runs and `owner` is not that stage. Plain `updateStageFile` does not check. Verify with new run-store tests: each stage running × start, complete and discard of each other stage → 409; `owner` = the running stage → allowed; another run → allowed; `updateStageFile` of `analysis.json` while the analysis runs → allowed.
- [x] 2.2 Remove the hand guards in `assignment.save`, `units.ts` (analysis/summary running), `api/speakers` (sample PUT) and `speakers/rediscover`. The suggest and rediscover routes keep one pre-check "any stage running" before the model call. Verify that tests 1.1 and 1.2 pass, and that `speakers-server`, `speakers-rediscover` and `units-job` tests pass with the new messages.

## 3. The stage-job module

- [x] 3.1 Create `src/lib/server/stage-jobs.ts` with `startJob(run, stage, { prepare?, work, failText? })`, `cancelJob(run, stage)`, `cancelAll(run)`, `runInRequest(run, stage, work)`, `trackRequest(run)` and the job handle (`signal`, `save`, `progress`, `finish`, `resetLater`), all writes with `owner` and "only while running". Replace the five job maps in `state.ts` with `stageJobs` and `requestJobs`. Verify with new `test/stage-jobs.test.ts` (temp `DATA_DIR`, fake work):
  - start answers before the work ends;
  - a second start → 409;
  - a prepare failure → failed and rethrow;
  - work that throws → failed with its message;
  - cancel → failed 「已取消」, decided from the signal only;
  - `failText` is applied;
  - a write after the stage was reset → false and nothing written;
  - finish → done and the result file exists before progress says not running;
  - the registry is empty after each end;
  - `cancelAll` stops the job and any request job.
- [x] 3.2 Update `test/state.test.ts` to the new state fields. Verify it passes.

## 4. Move each step onto the module

- [x] 4.1 `transcription.ts`: `startJob` with `work` ending in `job.finish`; remove its map and cancel function. Verify `transcript-server` tests pass; delete the cases there that only test the lifecycle (409 while running, cancel → 已取消) because 3.1 covers them.
- [x] 4.2 `units.ts`: `startJob`; `save` and `finish` through the handle; remove `cancelled` and the `e.message === '已取消'` check. Verify `units-job` tests pass, and delete the lifecycle-only cases.
- [x] 4.3 `analysis.ts`: `startJob` with `prepare` (restart: discard the analysis file and `resetLater` the summary; exchanges: clear the reply parts) and `failText` for the counts; every write in `runJob` through the handle. Verify `analysis*` tests pass with 已取消（已標記 x / 預期 y 句） unchanged, and delete the lifecycle-only cases.
- [x] 4.4 `summary-job.ts`: `startJob` with `prepare` (discard on restart, write the kept results on continue); writes through the handle. Verify `summary-job` and `summary-server` tests pass, and delete the lifecycle-only cases.
- [x] 4.5 Speakers: the first discovery in `api/speakers` uses `runInRequest`; `suggest` uses `trackRequest` (rediscover stays untracked, as before); the speaker cancel route calls `cancelAll` for request jobs; remove `speaker-jobs.ts` and `recordStage`. Verify `speakers-server`, `speakers-rediscover` and `delete-run` tests pass.
- [x] 4.6 The cancel routes (`transcript`, `units`, `analysis`, `summary`) call `cancelJob`; `deleteRun` calls `cancelAll`. Verify `runs-server` and `delete-run` tests pass.
- [x] 4.7 Add a grep test: no module except `stage-jobs.ts` passes `owner` to the run store or calls the `*WhileRunning` functions. Verify it passes, and that it fails when a stray call is added.

## 5. Integration and documents

- [x] 5.1 Run `npm run check`, `npm test` and `npm run test:e2e`. Verify all pass with no change to e2e expectations.
- [x] 5.2 Update `AGENT.md` (file map: `stage-jobs.ts`, `state.ts`, `runs.ts`; remove `speaker-jobs.ts`; the one-running-stage rule). Verify that no line still names a removed function (`cancelUnits`, `recordStage`, `startSpeakerJob`, the five job maps).

## Workflow follow-up

- The owner reviews and commits on `main` (title plus at most 3 STE bullets).
- Archive the change with `/opsx:archive`, which syncs the `analysis-runs` delta into the main spec.
