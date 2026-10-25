# Tasks

## 1. Storage module

- [x] 1.1 Add `lib/runs.js` (`createRun`, `listRuns`, `getRun`, `setStage`, `saveStageResult`, `recoverInterrupted`) with UUID validation, path containment, atomic per-file writes, per-run serialization, `version: 1`, and `DATA_DIR` override; verify with `npm test` unit tests in a temp dir covering creation, stage state transitions, the reset of later stages (and their files), listing order, corrupt `run.json`, traversal ids like `../x`, and interrupted-step recovery
- [x] 1.2 Add `data/` to `.gitignore`; verify `git status` does not list a file created under `data/`

## 2. Server

- [x] 2.1 Add `POST /api/runs`, `GET /api/runs`, `GET /api/runs/:id`, `PUT /api/runs/:id/transcript`, `PATCH /api/runs/:id/stages/analysis`, `PUT /api/runs/:id/analysis` with validation and error statuses (400 bad id/body, 404 unknown run); `candidates` optional on create and filled in by the speaker step; verify with an integration test against the running server (temp `DATA_DIR`)
- [x] 2.2 Record step state and results inside `/api/transcript` (create the run when no `runId`, stream `{stage:'run', runId}` first, running/done/failed, cancellation recorded as failed) and `/api/speakers` (needs `runId`; saves `speakers.json`, resets the analysis stage); verify with stubbed sources/model that files and states are right after success, failure and client abort
- [x] 2.3 Call `recoverInterrupted()` at startup; verify by killing the server during a stubbed slow step and restarting

## 3. Client

- [x] 3.1 Create the run on every load (YouTube via the new progress event; paste/sample via `POST /api/runs` + `PUT .../transcript`), keep `S.runId`, and pass `runId` to `/api/speakers`; verify in the browser that each source produces a `data/<uuid>/` folder with `run.json` and `transcript.json`
- [x] 3.2 Save the analysis: mark running/failed via `PATCH`, upload the finished result with `PUT`, debounce saving overrides; verify `analysis.json` appears with labels/links and updates after changing an override
- [x] 3.3 Add the "分析紀錄" list with per-step state chips (pending/running/done/failed, error tooltip), highlighting the open run, refresh after each step and via a refresh button; verify live state changes while a step runs and that a failed step shows red with its error
- [x] 3.4 Reopen a run from the list (rebuild `S` from saved data with no model/network call, create the player for YouTube runs) and add "從這一步繼續" for pending/failed next steps (speakers via `runSplit`, analysis via the analyze handler, without refetching earlier steps); verify reopening a finished run shows identical results, and resuming after a forced split failure does not fetch the transcript again

## 4. Docs

- [x] 4.1 Document the `data/` layout, step states, reopen/resume, `DATA_DIR`, and the local-storage note in `README.md` and `AGENT.md`; verify the documented layout matches the files a real run writes

## 5. Integration

- [x] 5.1 End-to-end: run the long Whisper debate through all three steps, reload the page, reopen the run and confirm identical results; kill the server mid-split, restart, and resume from the failed step
