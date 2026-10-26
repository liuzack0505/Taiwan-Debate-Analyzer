## Why

On Windows, saving a run file fails with `EPERM: operation not permitted, rename '…analysis.json.<pid>.<id>.tmp' -> '…analysis.json'`. `writeJson` in `lib/runs.js` writes a temp file and renames it over the target, and Windows refuses a rename onto a file that something else holds open at that moment. Seen on Windows 11 with Node 24:

- `npm test`: 7–8 of the analysis tests fail on every run (a different subset each time, which points to a timing race), with `EPERM` from `writeJson` (the same failures with the previous commit's code, so not caused by any recent change). They were found while checking `optimize-whisper-inference` task 4.2 (`npm test` green).
- In real use the same race happens because the page polls `GET /api/runs/:id` every 1.5 s during an analysis, and that route reads `run.json` **and** every result file, including the ~1 MB `analysis.json` that the job rewrites after each batch. The page only uses the progress while the step runs (`syncAnalysis` returns before touching the result files), so these reads are not even needed.

Measured on this machine with a reproduction (`scripts/repro-run-write-contention.mjs`): with no readers 200 of 200 saves succeed; with one reader (in the same process or another one) almost every save fails with `EPERM`. A retry of the rename fixes a single reader completely but, under overlapping readers, Windows can keep the file locked for 2–3 s, longer than a short retry. The cause is therefore the **reads**, and the best fix is to stop reading the files while the step runs.

The code was written and tested on macOS, where rename over an open file always succeeds. Since the project is tested on both macOS and Windows, run saving must work on both.

## What Changes

- **Live progress lives in server memory.** While a step runs, its phase and counts are kept in a per-run in-memory record and are no longer rewritten to `run.json` after every batch (during the sentence-end phase, after every cue's progress callback). The record is cleared when the step finishes or fails, after the result files and `run.json` have been written.
- **A small progress endpoint** `GET /api/runs/:id/progress` → `{ running, stage, progress }`, answered from memory only (no file access). The page polls it every 1.5 s while the open run's analysis runs, and loads the full run (`GET /api/runs/:id`) only when `running` is false or when a run is opened.
- **`GET /api/runs/:id` still returns everything**, with the live progress filled in from memory for a running step, so other callers and the tests keep working.
- **Keep the rename retry** as a fallback for programs outside the app (antivirus, indexers, an editor): up to a few seconds, then the original error, with the temp file removed.
- **Windows test run green**: the analysis and runs tests pass repeatedly on Windows.
- Out of scope: changing the format of the result files, a database, cross-process locking, caching the result files in memory, queueing the app's other reads (opening a run, the run list) behind saves.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `analysis-runs`: live progress is read from memory without touching the run's files and is not persisted; saving a run's files must succeed when another process is reading the file at the same moment, on Windows as on macOS.

## Impact

- Code: `lib/runs.js` (in-memory progress, `setProgress` no longer writes, `getRun` fills it in, `writeJson` retry), `server.js` (new route), `public/app.js` (`syncAnalysis` polls the progress endpoint), tests, `AGENT.md` endpoint list.
- Dependencies: none. No change to the result file format.
- Behaviour: progress is no longer in `run.json` on disk. After a server restart a running step is shown as interrupted (already the case through `recoverInterrupted`), so nothing is lost. A new API route is added.
- Risk: a poll that arrives between the job's last save and the clearing of the in-memory record, or before the first progress report, must still be handled (design decision 3). A rename can still be blocked by an outside program for longer than the retry; then the save fails with the original error.
- Unblocks `optimize-whisper-inference` task 4.2 (`npm test` green).
