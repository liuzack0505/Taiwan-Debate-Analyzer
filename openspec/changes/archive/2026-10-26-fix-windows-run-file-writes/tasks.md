# Tasks

## 1. Find the cause

- [x] 1.1 Write a contention reproduction (one writer saving a ~1 MB JSON through the real `lib/runs.js` path 200 times, 4 reader loops on the same file; a variant with the reader in a separate process). Verify: on this Windows machine it prints the error codes and counts, and the report says which cause applies (own reads, external program, or two writers) before any fix is written.

## 2. Keep progress in memory

- [x] 2.1 In `lib/runs.js` keep live progress in an in-memory map set by `applyStage` when a step becomes `running` and removed on any other status (after the files are written); make `setProgress` update it synchronously with no file access; make `getRun` fill `stages[stage].progress` from it for a running step. Verify: unit tests show `setProgress` leaves `run.json` unchanged on disk, `getRun` returns the progress while running, and done, failed and cancelled steps clear it.
- [x] 2.2 Add `GET /api/runs/:id/progress` in `server.js` (`{ running, stage, progress }` from memory only; 400 for a malformed id) and update the page's `syncAnalysis` in `public/app.js` to poll it while the open run's analysis runs and to load the full run only when `running` is false or a run is opened. Verify: a server test shows the endpoint answers while the run files are locked/unreadable and never opens them, answers `running: true` with no progress right after the step starts and `running: false` after it ends; start an analysis in mock mode from the page and confirm the progress bar updates and the results render, with no console errors.

## 3. Fallback for outside readers

- [x] 3.1 Make `writeJson` retry `rename` on `EPERM`/`EBUSY`/`EACCES` with a growing wait for about 3 s, then rethrow the original error and remove the temp file (injectable `rename`/`wait`). Verify: unit tests cover succeed-after-transient-errors and always-fails (original error, old file kept, no temp file), and that other error codes are not retried.
- [x] 3.2 Keep the contention test (`test/runs-write.test.js` with its reader fixture) running on every OS with other-process and in-process readers at a modest rate. Verify: it passes 10 runs in a row on Windows, and passes unchanged on macOS (first-try renames). _Windows: 10/10 runs passed. macOS: not run here, unverified; expected to pass because renames succeed on the first try. Run `npm test` on a Mac to confirm._

## 4. Confirm and document

- [x] 4.1 Run `npm test` five times on Windows. Verify: all green every time, with no assertions removed or loosened in the analysis or runs tests (progress is read through `getRun`/the API).
- [x] 4.2 Update `AGENT.md` (the new route, progress is memory-only, the rename retry codes and window) and drop the stale mention of progress being stored in `run.json`. Verify: the documented route, codes and attempt count match the code.
