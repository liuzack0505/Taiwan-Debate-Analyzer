# Design

## Context

Today the browser builds the sentences, loops over batches of 20 against `/api/classify` and `/api/link`, keeps results in `S.labels`, and saves once with `PUT /api/runs/:id/analysis`. The speaker split is a server step (`runs.recordStage`), but it is tied to the HTTP request: `streamed()` aborts the work when the browser disconnects. See proposal.md.

The sentence logic (`applyCorrections`, `markTrimmed`, `buildSentences`) is in `public/segment.js` and has no DOM code. The run folder already holds what the server needs: `transcript.json` (cues) and `speakers.json` (speakers, corrections, segments, candidates).

## Goals / Non-Goals

**Goals:**
- A running analysis depends only on the server. The page cannot start, stop or change it except through the explicit start and cancel requests.
- No Jev result that has been paid for is lost to a cancel, a failure or a server stop.
- The user can continue from the first batch not yet analyzed, or restart.

**Non-Goals:**
- Making the transcript and speaker-split steps independent of the browser. They keep `streamed()` and still stop on disconnect.
- Surviving a server restart by resuming automatically. After a restart the step is failed and the user continues by hand.
- Running several analyses at the same time for one run.

## Decisions

1. **Background job, started by a request.** `POST /api/runs/:id/analysis` with `{ mode: 'continue' | 'restart' }` checks the run, marks the analysis step `running`, starts the job without awaiting it, and returns 202 at once. The job is a plain async function in `lib/analysis.js`. A map `jobs: runId -> { abort: AbortController }` in the server process holds running jobs. The request has no link to the job, so a disconnect cannot reach it. Alternative: keep `streamed()` and ignore the abort. Rejected: the page would still hold the progress stream, and a reload would lose it.

2. **Progress is read by polling.** The job writes `progress: { phase, done, total }` into the analysis stage in `run.json` after every batch. `GET /api/runs/:id` already returns the run, so the page polls it every 1.5 s while the open run's analysis is `running`, and stops when the open run changes or the step leaves `running`. Alternative: Server-Sent Events. Rejected: it needs reconnect handling for no gain at this size.

3. **The server rebuilds the sentences from the run's saved files.** `lib/analysis.js` reads `transcript.json` and `speakers.json`, applies `markTrimmed(applyCorrections(...))`, maps trimmed cues to the `trimmed` pseudo-speaker, calls `buildSentences`, and builds each item's context as `contextFor` does today, using `CONTEXT_BEFORE`. Candidate labels (`號碼 名稱`) are built the same way as in the page. It imports `public/segment.js` so the two cannot disagree. The request carries no sentences.

4. **Save after every batch.** After each batch of 20, the job writes `analysis.json` atomically with `{ candidates, labels, links: [], overrides, meta, complete: false, fingerprint }`. The fingerprint is a hash of the item ids, speakers and texts. When all candidate sentences have labels, the job runs the link phase, writes the same file with `links` and `complete: true`, and calls `completeStage`.

5. **Failure, cancel and interrupt keep the file.** On an error or a cancel the job calls `setStage('analysis', { status: 'failed', error })` and leaves `analysis.json` as it is, with the labelled and expected counts in the message. `recoverInterrupted()` at startup does the same for steps left `running`, so a server kill keeps the labels of finished batches. The rule "completing an earlier step resets later steps and deletes their files" still removes a partial file when the user re-splits.

6. **Continue and restart.** `mode: 'restart'` deletes `analysis.json` and starts at batch 1. `mode: 'continue'` reads the saved file, recomputes the fingerprint, and returns 409 if it differs or the file is missing. Otherwise it classifies only the candidate sentences without a label, in batches of 20, then does the link phase for all labels. Overrides in the file are kept on continue.

7. **Cancel.** `POST /api/runs/:id/analysis/cancel` aborts the job's `AbortController`, or returns 404 when no job is running. `classify` and `link` in `lib/jev.js` take the `signal` and check it between sentences in `mapPool`, so a cancel stops new Jev calls within one sentence; the finished part of the current batch is kept. The job then records `failed` with `已取消`.

8. **Coverage check.** The job is done only when the label count equals the candidate sentence count. If a batch ends with fewer labels than expected, the job fails with `分析結果不完整：已標記 N / 預期 M 句` and keeps the file.

9. **Refuse a step already running.** `runs.setStage` with `status: 'running'` fails with `RunError` 409 when the step is already `running`; the analysis start route returns it before any Jev call. `recordStage` for the other steps gets the same protection.

10. **Page.** The page starts the job, then reads state only. It keeps no label map of its own: `S.labels`, `S.links`, `S.meta` are filled from `GET /api/runs/:id` for the open run, and `resetAnalysis()` only clears the display and stops the poll. The run bar shows progress and a Cancel button while running, and "接續（還有 N 句）" and "從第 1 批重跑" for a failed step with partial labels. The results view shows a notice with the not-analyzed count for partial labels.

11. **Overrides and removed routes.** `PUT /api/runs/:id/overrides` takes `{ overrides: [[id, category], ...] }`, replaces only `overrides` in the saved file, and returns 409 if no file exists. `PUT …/analysis`, `PATCH …/stages/analysis`, `/api/classify` and `/api/link` are removed.

12. **Mock mode unchanged.** Without `TYPESAFE_API_KEY`, `classify` and `link` return mock results, so the job runs in tests with no network.

## Risks / Trade-offs

- A job lives in server memory. A server stop ends it. The saved labels make continue cheap, but the user has to press it.
- The page polls every 1.5 s during an analysis. Each poll reads small files only.
- A user who edits corrections in a partial result and then restarts loses those corrections. Restart discards the whole file; the button says so.
- The server depends on `public/segment.js`. It is plain JS and the tests already import it; a task checks the server imports it cleanly.
- Removing four routes breaks any outside script that used them. The README documents none, and the page was the only caller.
- Older runs saved by the browser have `analysis.json` without `complete` or `fingerprint`. The server treats a file without `complete` as finished, so they open as before, and continue is refused for them.
