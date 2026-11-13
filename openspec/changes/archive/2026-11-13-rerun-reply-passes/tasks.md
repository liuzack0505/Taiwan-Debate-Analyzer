# Tasks

## 1. Server: steps and the speaker save

- [x] 1.1 In `src/lib/server/runs.ts`, add `keepLater` to `StageExtra`: `completeStage` with it marks the step done and does not reset the later steps. Verify: a unit test in `test/runs.test.ts` completes the analysis with `keepLater` and the summary stays done with its file; without it the summary is pending and its file is gone.
- [x] 1.2 Add `sameSections` to `src/lib/shared/exchanges.ts` (from, to, kind in order; null, missing and empty are the same). Verify: a unit test in `test/exchanges.test.ts`.
- [x] 1.3 In `src/lib/server/assignment.ts`, compare only speakers, segments and candidates (`sameSpeakers`); a kind-only save writes `speakers.json` and changes no step. Verify: an API test: a kind-only `PUT /speakers` on a run with a done analysis keeps the unit step, the analysis (every label) and the summary; a turn-point change still makes the analysis pending and deletes `analysis.json`.

## 2. Server: the analysis job

- [x] 2.1 In `src/lib/server/analysis.ts`, save `sections` (the sections read at the start) with every version 4 save; seed `meta.mode` and `meta.model` from the saved meta on continue; `continue` drops the saved links, judgments, follow-ups and link cost when the saved sections differ from the current ones. Verify: test: cancel in the reply passes, change a kind, continue → links made again with the new sections and `analysis.sections` equal to the new sections.
- [x] 2.2 Add mode `replies` to `startAnalysis` and the route: the checks of design Decision 1 (409 for no version 4 analysis, another fingerprint, missing labels, a running job; 400 for an unknown mode), the settings mix, the empty reply data written before the job starts, no classification. Verify: tests with a fake Jev that counts classification requests: 0 requests in mode `replies`, labels, overrides and edits unchanged, the four reply passes saved; a second start while it runs is 409; a run with missing labels is 409.
- [x] 2.3 The job completes with `keepLater` when it classified no unit; `restart` resets the summary when it starts. Verify: tests: the summary stays done after mode `replies`; a restart makes the summary pending at once.
- [x] 2.4 Cancel and continue of mode `replies`. Verify: test: cancel in the link or answer pass → step failed, labels kept, `complete: false`; continue → 0 classification requests, done, the links saved before the cancel are not changed.

## 3. Page

- [x] 3.1 Add `replyJevEstimate` to `src/lib/shared/estimates.ts`. Verify: `test/estimates.test.ts`: host units only, and with judgments and follow-ups; the cost is under US$0.01 for the TVBS sizes.
- [x] 3.2 `src/lib/client/app.svelte.ts`: `analysisSections`, `repliesStale`, `repliesInfo` (estimate), `startAnalysis('replies')` (empties the local reply data, keeps labels and corrections), `setSections` without a confirmation or a reset, `#suggestNow` clears the analysis only when the server says the analysis step is pending. Verify: `npm run check` has 0 errors; the component test of the step head and the e2e test of 3.4.
- [x] 3.3 `AnalysisPanel.svelte`: button `#redo-replies` 「只重做回應分析」, line `#replies-info`, notice `#replies-stale`, 「回應分析中斷」 when all labels are saved; `Results.svelte`: the same notice with the button. Verify: a component test renders the button with the estimate for a done version 4 analysis and hides it while a job runs.
- [x] 3.4 e2e (`e2e/speakers.spec.ts`): after an analysis, a kind change shows no confirmation, the analysis stays done, the notice is shown on the analysis step and the results; 「只重做回應分析」 runs, the notice goes away and the statistics do not change. Verify: `npm run test:e2e` passes.

## 4. Docs and checks

- [x] 4.1 Update AGENT.md (analysis.ts, runs.ts, assignment flow, estimates.ts, AnalysisPanel, endpoints, data shapes). Verify: the rows name mode `replies`, `sections` in `analysis.json`, `keepLater` and the kind-only save.
- [x] 4.2 `npm run check`, `npm test` and `npm run test:e2e` pass. Verify: 0 errors, all unit and e2e tests green; numbers recorded here. Result: check 0 errors, 519 unit tests (78 files; new: `test/analysis-replies.test.ts` 5, runs 1, exchanges 1, estimates 1, step heads 1), 64 e2e tests (new: the kind change and 「只重做回應分析」 in `e2e/speakers.spec.ts`). The e2e app runs the built server in mock mode, which covers the smoke check of AGENT.md (sample, analysis, results) without console errors.
- [x] 4.3 `openspec validate rerun-reply-passes --strict` passes. Verify: the command says the change is valid.
