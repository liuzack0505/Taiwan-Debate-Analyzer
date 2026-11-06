# Proposal

## Why

The five steps put their title, counts and buttons in different places. Steps 3 (切分單位) and 4 (逐句分類) already use a clear order: the video title, the step name, then one card with what the step will do or did (counts, tokens, cost) and the buttons. The other steps do not:

- Step 1 (影片來源) has no video title line above the step name, and its buttons are at the bottom of the form or of a status card.
- Step 2 (發言者分段) puts "重新建議講者" next to the save status and puts step 4's estimate ("候選人發言共 … 句 … 約 US$…") and "下一步：切分單位" in a footer under the transcript.
- Step 5 (政見摘要) has no video title, and its buttons are in the summary's own heading row.
- No step except 4 says how many tokens or how much money its model step will cost.

The owner wants every step to look the same, so that the user always finds the facts and the buttons in the same place.

## What Changes

- Every step view starts with the same header, under the step banner:
  1. the video title (small),
  2. the step name (the page heading),
  3. one card that holds one or two lines about the step (what goes in, what came out, and a token and cost estimate when the step calls a paid model) and **all** the buttons of the step. Notices and errors of the step go in the same card.
- Every step has the same four buttons, shown by the step's state:

  | Step | Start | While it runs | When done |
  |---|---|---|---|
  | 1 影片來源 | 開始轉錄 | 取消 | 下一步, 重新轉錄 |
  | 2 發言者分段 | 開始建議 | 取消 | 下一步, 重新建議 |
  | 3 切分單位 | 開始切分 | 取消 | 下一步, 切分變動的 N 輪, 全部重新切分 |
  | 4 逐句分類 | 開始分析 | 取消 | 下一步, 重新分析 |
  | 5 政見摘要 | 產生結論 | 取消 | 重新產生 (no next step) |

  "下一步" has no step name after it. The start button also continues a step that stopped part way (it does only the missing part); the redo button does the whole step again, with a confirmation when later steps are done or the audio is sent again. **BREAKING** The step banner loses its "重做" buttons: redo is only in each step's card. Two steps differ:
  - Step 2: the turn points come from the speaker diarization of step 1 (MAI-Transcribe-2), so step 2 never places them again by itself. "開始建議" and "重新建議" only ask the turn model, in one request, for the speaker and the section kind of each turn. "重新建議" keeps the turn points the user placed and the kinds the user chose, and does not find the candidates again.
  - Step 3 has two redo buttons: "切分變動的 N 輪" cuts only the turns that changed in step 2 or were never cut (N is that count; shown only when N > 0), and "全部重新切分" discards all units and cuts every turn again.
- Step 1: the card holds the transcription line (before: the cost per audio hour; after: how it was transcribed, the number of cues, the length and the cost). The video card, the candidates and the reference transcript stay below.
- Step 2: the card holds only the speaker line (turn points, turns, the turn model estimate) and the unknown speakers. The classification line "候選人發言共 … 句 … 約 US$…" is shown only on step 4, and the model note is removed. The footer under the transcript goes away. "重新建議講者" becomes "重新建議", and "從這一步繼續" becomes "開始建議".
- Step 3: the card gets a token and cost estimate for the turns that are not cut yet (and for all turns, next to "全部重新切分"). The unit job gets a mode that cuts every turn again.
- Step 4: the download and publish buttons move into the card. The interrupted box's "接續分析" and "從第 1 批重跑" are replaced by "開始分析" (continue) and "重新分析" (restart).
- Step 5: the card holds the summary line (candidates and policy sentences, with the estimate). **BREAKING** The OpenRouter notice of the summary is removed (the owner's choice), so the disclosure requirement of `policy-summary` is removed. "重試沒做完的" and "全部重做" are replaced by "產生結論" (continue) and "重新產生" (restart). The public website's summary section does not change.
- The second step is renamed from "發言者分段" to "講者與段落" (speakers and sections): MAI cuts the turns in step 1, and this step sets the speaker and the section kind of each turn.
- **BREAKING** (UI only) button labels and positions change; element ids stay the same where a button keeps its job, so that tests and links keep working.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `policy-summary`: the requirement "Disclosure of external processing" is removed.

- `app-shell`: a new requirement that every step starts with the same header (title, step name, one card with the step's facts, estimate and all its buttons), and a new requirement for the same four buttons on every step; the requirement "Only cancel is offered while the analysis runs" changes so that a done analysis offers "下一步" and "重新分析".

## Impact

- Code: a new `src/lib/components/StepHead.svelte`; `SourceStep.svelte`, `SpeakersStep.svelte`, `UnitsStep.svelte`, `AnalysisPanel.svelte`, `SummaryStep.svelte`, `PolicySummary.svelte` (the step page passes its buttons to the header; the public website keeps its own heading row); estimate helpers in a new `src/lib/shared/estimates.ts`; a way to cancel the speaker suggestions (the request stops when the page cancels it); step 2's banner redo calls the suggestions; a mode `all` for `POST /api/runs/:id/units`; `analyzeInfo` in `src/lib/client/app.svelte.ts` uses them; CSS in `src/lib/styles/app.css`.
- Tests: component tests for the header of each step, and e2e tests that look for buttons in their new place (ids do not change).
- Docs: `README.md`, `README.en.md` and `AGENT.md` where they say where a button is.
