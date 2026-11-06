# Tasks

## 1. Shared parts

- [x] 1.1 Add `src/lib/components/StepHead.svelte` (props `title`, `name`; snippets `info`, `actions`, `notes`) that renders the video title, the `h1` step name and one card with the lines, the `.actions` row and the notes. Add its CSS in `src/lib/styles/app.css` (reuse the spacing of today's step 3 and 4 cards).
- [x] 1.2 Add `src/lib/shared/estimates.ts` with `transcriptionCost`, `turnModelEstimate`, `unitSplitEstimate`, `classifyEstimate` (today's `analyzeInfo` formula, unchanged) and `summaryEstimate`, and a `formatEstimate` that gives "粗估約 X 萬 token，約 US$Y。" (no US$ part when the model is not Claude Haiku 5.5; Jev keeps its own price). Unit tests pin the numbers against the measured TVBS runs: turn model about US$0.01, unit split about US$0.03, summary about US$0.004, Jev the same text as today.
- [x] 1.3 Make `analyzeInfo` in `src/lib/client/app.svelte.ts` use `classifyEstimate`, and add derived lines `speakersInfo` and `summaryInfo` (steps 1 and 3 build their lines in their own components, which already have the data). `capInputs` moves to `src/lib/shared/policy.ts` so the page caps the summary input like the server; `/api/config` reports the split model as `units.model`.
- [x] 1.4 Step 2 runs only the turn model again: `askRedo('speakers')` calls `suggest()` (keeps the user's turn points and kinds, does not find the candidates again) in place of `runSplit()`. Cancel: `cancelSuggest()` calls `POST /api/runs/:id/speakers/cancel`, which aborts the run's speaker job (`src/lib/server/speaker-jobs.ts`), and stops waiting; a closed page alone does not stop the job. Tests: a cancelled request saves no marks, a closed page still saves; the banner redo keeps a hand-placed mark.
- [x] 1.5 Unit job `mode`: `POST /api/runs/:id/units` takes `{ mode: 'changed' | 'all' }` (default `changed`, today's behavior); `all` discards the saved units first and cuts every turn. The client gets `startUnits(mode)`; the step counts N (turns with no units) itself. Test: `all` sends every turn to the splitter, `changed` only the turns with no units.

## 2. Steps

- [x] 2.1 Step 3 (`UnitsStep.svelte`): use `StepHead`; add the estimate for the turns not cut and for all turns; buttons `#start-units` 開始切分, `#cancel-units` 取消, `#to-analysis` 下一步, `#redo-units-changed` 切分變動的 N 輪 (`startUnits('changed')`, only when N > 0), `#redo-units-all` 全部重新切分 (`askRedo('units')` → `startUnits('all')`).
- [x] 2.2 Step 4 (`AnalysisPanel.svelte`): use `StepHead`; move CSV, JSON and the publish control into the card; buttons `#analyze` 開始分析 (continues when partial results are saved), `#cancel-analysis` 取消, `#to-summary` 下一步, `#redo-analysis` 重新分析 (`askRedo('analysis')`); remove the interrupted box's own buttons and keep its message in the card.
- [x] 2.3 Step 2 (`SpeakersStep.svelte`): use `StepHead`; the card shows the speaker line, `#unknown-marks`, `#split-status`, `#save-status` (no `#analyze-info` and no `#speakers-note`), and the buttons `#start-speakers` 開始建議 (when the step is not done: `resume()`), `#cancel-speakers` 取消, `#to-units` 下一步, `#suggest` 重新建議 (`askRedo('speakers')` → `suggest()`); remove `.step-foot` and `#resume`.
- [x] 2.4 Step 1 (`SourceStep.svelte`): use `StepHead` with the video title; the card shows the transcription line and the buttons `#load` 開始轉錄 (new run; `resume()` on a saved run that is not done), `#cancel-transcribe` 取消, `#next-speakers` 下一步, `#redo-source` 重新轉錄 (`askRedo('source')`); `#load-status`, `#source-status` and `#source-meta` go in the card; the video card, candidates and reference transcript stay below.
- [x] 2.5 Step 5 (`SummaryStep.svelte`, `PolicySummary.svelte`): use `StepHead`; the card shows the summary line with the estimate (no OpenRouter notice), `#summary-progress`, and the buttons `#start-summary` 產生結論 (continues when some candidates are saved), `#cancel-summary` 取消, `#redo-summary` 重新產生 (`askRedo('summary')`); `PolicySummary` hides its own heading row on the step page only, and the public website looks the same as before.

## 3. Tests and docs

- [x] 3.1 Component tests: one test per step that checks the order (title, step name, card) and the buttons and labels for not started, running, stopped part way and done; the step 2 test checks that there is no footer, no `#analyze-info` and no `#speakers-note`.
- [x] 3.2 Update e2e tests that use the old labels (重新建議講者 and so on), `#resume`, `#continue-analysis`, `#restart-analysis`, `#retry-summary`, `#restart-summary`, the old footer or the heading rows.
- [x] 3.3 `README.md`, `README.en.md`, `AGENT.md`: say where the buttons and the estimates are, and the four buttons of each step.
- [x] 3.4 Run `npm run check`, `npm test` and `npm run test:e2e`; all pass. Open the TVBS run `46c98b66` in the browser and take one screenshot of each step's header to compare the five headers.

## 4. Changes asked during apply

- [x] 4.1 Remove the 重做 buttons from the step banner (`StepBanner` loses `onRedo`, `StepState` loses `redo`, the `.bredo` CSS goes); tests use the card buttons.
- [x] 4.2 Rename step 2 to 「講者與段落」 everywhere (banner, page title, home steps, messages, docs).
- [x] 4.3 Step 2's card drops the classification line and the model note; step 5's card drops the OpenRouter notice; step 3's estimate joins the count line; 「下一步」 is the same size as the other buttons and is the only one on the left.
- [x] 4.4 Every cost in a card starts with the name of the button it belongs to: 開始轉錄 / 重新轉錄, 重新建議, 開始切分 / 切分變動的 N 輪 / 全部重新切分, 開始分析 / 重新分析, 產生結論 / 重新產生 ("重新分析粗估約 …").
