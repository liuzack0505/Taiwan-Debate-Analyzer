# Design

## Context

See proposal.md — Why. Observed in the code:

- `lib/runs.js` `writeJson(file, data)`: temp file + `rename`. All writes of one run go through `withLock(id, …)`; reads (`readRun`, `getRun`, `listRuns`, the stage-file reader) are not queued.
- `setProgress(id, stage, progress)` reads `run.json`, checks the step is running, sets `stages[stage].progress` and rewrites `run.json` — after every batch and, in the sentence-end phase, after every cue (`lib/analysis.js`). `applyStage` clears `progress` when the step leaves `running`.
- `GET /api/runs/:id` → `getRun` reads `run.json` plus `transcript.json`, `speakers.json`, `analysis.json`.
- `public/app.js` `syncAnalysis(runId)`: fetches `GET /api/runs/:id`; if the analysis step is `running` it only uses `stages.analysis.progress` and returns; the result files are used only when the step is not running.
- Reproduction (task 1.1) on Windows: no readers → 200/200 saves; one reader (same or another process) → almost all saves fail with `EPERM`. Plain retry fixes a single reader (200/200) but, with overlapping readers, the lock can last 2–3 s.

## Goals / Non-Goals

**Goals:** the page's polling never opens the run files while a step runs; saves still survive outside readers; the Windows test run is stable; macOS behaviour unchanged.

**Non-Goals:** caching result files in memory, queueing other reads behind saves, cross-process locking, changing the file format.

## Decisions

1. **Progress is memory-only.** `lib/runs.js` keeps `live = new Map()` of run id → `{ stage, progress }`. `applyStage` sets `{ stage, progress: undefined }` when a step becomes `running` and deletes the entry for any other status; this happens after the result files and `run.json` of that call are written, so a poll that sees "not running" always finds the final files. `setProgress` becomes a synchronous update of the entry (only if the entry's stage matches) with no lock, no file access and no `run.json` rewrite. Alternative considered: caching the whole run data in memory — rejected, the page needs only progress, and a full cache needs invalidation and memory.
2. **`getRun` overlays the live progress.** For a step whose status is `running`, `getRun` (and `listRuns` summaries if they expose it) fills `stages[stage].progress` from the entry, so callers and tests that read `run.stages.analysis.progress` through the API/`getRun` keep working. `run.json` on disk no longer carries `progress`.
3. **`GET /api/runs/:id/progress`** in `server.js` returns `{ running: boolean, stage, progress }` from the map only (an unknown or invalid id gives `running: false` / 400 for a malformed id; it never touches the files). `syncAnalysis` calls it first: `running: true` → show progress and keep polling; `running: false` → do the existing full `GET /api/runs/:id` path (results, failure notice, stop polling). Two edge cases are covered by this order: a poll right after the step started but before the first progress report returns `running: true` with no progress (the entry exists from `applyStage`), and a poll right after the finish returns `running: false` only once the files are written.
4. **Keep the rename retry for outside programs.** `writeJson` retries `rename` on `EPERM`/`EBUSY`/`EACCES` with a growing wait (5 ms up to a cap) for about 3 s in total, then throws the original error and removes the temp file; `rename`/`wait` are injectable for tests. The first version waited about 1 s and a contention test with several overlapping readers still failed about 1 run in 6, so the window is lengthened. Alternative: queue the app's reads behind the per-run lock — not needed once polling no longer reads files.
5. **Tests.** (a) `writeJson` retry unit tests with an injected failing `rename` (succeeds after 3 transient errors; always fails → original error, old file kept, no temp file; other error codes not retried). (b) A contention test with other-process and extra readers at a modest rate (kept from the first iteration, `test/runs-write.test.js`). (c) A test that polling the progress endpoint during an analysis opens no run file (spy on `fs` reads of the run folder, or assert the answer is available while the files are locked) and that progress overlays in `getRun`. (d) The existing analysis tests keep their assertions; where they read progress they do so through `getRun`/the API, which still returns it.

## Risks / Trade-offs

- [Progress not on disk] → it was never needed after a restart: a running step is already marked failed (interrupted) by `recoverInterrupted`, and the saved partial labels are unchanged.
- [Stale in-memory entry if a job dies without reaching `applyStage`] → `recordStage`/the job already mark the step failed in every exit path; the entry is deleted in the same `applyStage` call. A test checks that a failed and a cancelled step clear it.
- [Other reads still touch the files (opening a run, run list, tests polling `getRun`)] → they are occasional compared with the old 1.5 s poll, and the retry covers them.
- [Outside programs holding the file longer than ≈3 s] → the save fails with the original error, as before the change, but far less likely.
- [New API route] → additive; the old route is unchanged apart from where `progress` comes from.

## Migration Plan

No data migration. Existing `run.json` files that contain a `progress` field from an older version are harmless: for a step that is not running it is ignored, and a step recorded as running is turned into failed (interrupted) at startup. Rollback: revert the commit.

## Open Questions

- None blocking.
