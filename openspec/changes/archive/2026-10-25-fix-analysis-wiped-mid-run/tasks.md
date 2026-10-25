## 1. Server job

- [x] 1.1 Add `lib/analysis.js`: read the run's `transcript.json` and `speakers.json`, rebuild the sentences with the functions from `public/segment.js`, build candidate labels and per-sentence context as `app.js` does, and compute the fingerprint
- [x] 1.2 In `lib/analysis.js`, classify in batches of 20, write `analysis.json` atomically after every batch (`complete: false`), then run the link phase with the `maxLinkCandidates` window, write `complete: true` and call `completeStage`
- [x] 1.3 Report `progress: { phase, done, total }` in the analysis stage of `run.json` after every batch
- [x] 1.4 On error or cancel, record the step as failed with the labelled and expected counts and keep `analysis.json`; make `recoverInterrupted()` keep it as well
- [x] 1.5 Make `classify` and `link` in `lib/jev.js` take an abort `signal` and stop between sentences in `mapPool`
- [x] 1.6 Make `runs.setStage` refuse `status: 'running'` for a step already running (409), for all three steps

## 2. Routes

- [x] 2.1 Add `POST /api/runs/:id/analysis` (`mode: 'continue' | 'restart'`) that starts the job without awaiting it and returns 202; `continue` returns 409 when the fingerprint differs or no partial file exists; keep running jobs in a map by run id
- [x] 2.2 Add `POST /api/runs/:id/analysis/cancel` (404 when no job is running)
- [x] 2.3 Add `PUT /api/runs/:id/overrides` that changes only `overrides` in the saved file (409 when no file exists)
- [x] 2.4 Remove `PUT /api/runs/:id/analysis`, `PATCH /api/runs/:id/stages/analysis`, `/api/classify` and `/api/link`
- [x] 2.5 Treat an `analysis.json` without `complete` (saved by the old page) as finished

## 3. Page

- [x] 3.1 Rewrite the analyze handler in `public/app.js` to start the job, then poll `GET /api/runs/:id` every 1.5 s for the open run, and stop when the open run changes or the step leaves `running`
- [x] 3.2 Fill `S.labels`, `S.links`, `S.meta` only from server data for the open run; make `resetAnalysis()` clear the display and stop the poll, with no request
- [x] 3.3 In the run bar, show progress and Cancel while running, and "接續" and "從第 1 批重跑" for a failed analysis with partial labels
- [x] 3.4 Show the partial-results notice with the not-analyzed count in the results view
- [x] 3.5 Change `saveAnalysis()` / `saveAnalysisSoon()` to send only the overrides, and remove the browser-side `PATCH` and `localStage('analysis', ...)` calls

## 4. Tests and checks

- [x] 4.1 Add `test/analysis.test.js` in mock mode: sentences built from saved files match `buildSentences`; a complete run is done with all labels; the file is written after each batch; a cancel keeps the partial labels and records failed; continue classifies only unlabelled sentences; restart discards the file; a changed fingerprint refuses continue
- [x] 4.2 Add server tests: the start route returns 202 and the job finishes after the client disconnects, a second start returns 409, overrides change only `overrides`, and a labels write is rejected
- [x] 4.3 Update the run tests for the 409 rule and for `recoverInterrupted()` keeping a partial file, then run `npm test`
- [x] 4.4 Update `README.md` and `AGENT.md` for the new routes, the removed ones, and continue/restart
- [x] 4.5 In the browser in mock mode: close the tab during an analysis and check it finishes; open another run mid-way and check the first keeps running; cancel, then continue, and check only the missing sentences are classified
