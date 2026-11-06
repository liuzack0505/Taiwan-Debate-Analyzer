# Design

## Context

See proposal.md for the motivation. Today each step builds its own top:

| Step | Component | Title line | Facts | Buttons |
|---|---|---|---|---|
| 1 影片來源 | `SourceStep.svelte` | none (`h1` only) | `#source-status` / `#source-meta` in a card at the bottom of the form | `#load`, `#cancel-transcribe`, `#resume`, `#next-speakers` at the bottom |
| 2 發言者分段 | `SpeakersStep.svelte` | `.crumb` + `h1` | `#speakers-note`, `#split-status`; step 4's `#analyze-info` in `.step-foot` | `#suggest` next to `#save-status`; `#resume`; `#to-units` in `.step-foot` |
| 3 切分單位 | `UnitsStep.svelte` | `.crumb` + `h1` | `#units-count`, `#units-unknown` in `.units-bar` card | `#start-units`, `#cancel-units`, `#to-analysis` in the card |
| 4 逐句分類 | `AnalysisPanel.svelte` | `.crumb` + `h1` | `#analyze-info` in a card | `#analyze`, `#cancel-analysis`, interrupted box in the card; CSV, JSON and publish in the heading row |
| 5 政見摘要 | `SummaryStep.svelte` → `PolicySummary.svelte` (`page`) | none (`h1` only) | none | `#summary-actions` in the summary heading row |

`PolicySummary.svelte` is also used without `page` on the public website.

## Goals / Non-Goals

**Goals:**
- One component draws the top of every step, so the order and the spacing cannot drift again.
- Each step's facts line and buttons come from that step's state; the component only lays them out.
- Element ids stay the same, so tests and code that look for `#analyze`, `#to-units`, `#start-summary` and so on keep working.

**Non-Goals:**
- No change to what a button does, to the step order, to the step banner (except that it loses its 重做 buttons), or to the body of a step (transcript, unit list, results, summary cards).
- No change to the public website.
- No exact billing. The estimates are rough and say so.

## Decisions

1. **`StepHead.svelte` with snippets.** Props: `title` (the video title, may be empty), `name` (the step name, rendered as `h1`), and three snippets: `info` (the facts lines), `actions` (the buttons and the progress), `notes` (notices and errors, optional). It renders `.crumb`, `h1`, then one `.card.step-card` with `info`, then `.actions` with `actions`, then `notes`. Steps 3 and 4 move to it first because they already match; the others follow. *Alternative:* copy the markup into each step. Rejected: that is how the steps drifted.

2. **Estimates in one shared module, `src/lib/shared/estimates.ts`.** Each function takes counts the client already has and returns `{ tokens, usd | null }`:
   - transcription: audio seconds × US$0.10 per hour (MAI-Transcribe-2). Before the transcription the length is not known, so step 1 shows the rate ("約 US$0.10／音訊小時"); after it, the length from the last cue and the cost.
   - turn model: characters of the transcript × 1.3 tokens + a fixed prompt per batch of 40 voice turns, with Haiku 5.5 prices (US$0.10 / US$0.50 per million tokens in / out). Checked against the measured TVBS run (US$0.0097).
   - unit split: characters of the turns not cut yet, same way; checked against the measured US$0.03 per debate.
   - Jev classification: the existing `analyzeInfo` formula moves here unchanged.
   - summary: characters of each candidate's policy sentences, capped like `capInputs`; checked against the measured US$0.0044.
   The USD value is shown only when the step's model is the default Haiku 5.5 (from `/api/config`); with another model, only the tokens are shown. *Alternative:* a price table for many models. Rejected: prices change, and the owner uses the default.

3. **What each card says.** Before the step runs: what goes in and the estimate. After it is done: what came out. The proposal lists the lines; the texts follow the style of the two existing lines ("共 92 輪發言：已切 361 個單位。").

4. **Four buttons, by state.** Every step uses the same four buttons, with the owner's labels (see the table in proposal.md). In the card the order is: the main button first, then the secondary one.
   - Not started, or stopped part way: the start button (開始轉錄, 開始建議, 開始切分, 開始分析, 產生結論). When some work is already saved, it continues and does only the missing part (the existing `continue` modes of the analysis and the summary, the existing "split the turns not cut yet" of the unit step, `resume()` for steps 1 and 2).
   - Running: the progress and 取消 only (keeps the analysis rule).
   - Done: 下一步 (main) and the redo button (重新轉錄, 重新建議, 重新分析, 重新產生; step 3 has two, see decision 8). The redo button calls `askRedo(step)`, which asks for confirmation before it clears later steps. The step banner has no redo button any more (the owner removed it): `StepBanner` loses `onRedo`, and `StepState` loses `redo`. Step 5 has no 下一步.
   - "下一步" is the whole label; the next step's name is not shown.
   Ids: a button keeps its id where it keeps its job (`#load`, `#cancel-transcribe`, `#next-speakers`, `#to-units`, `#start-units`, `#cancel-units`, `#to-analysis`, `#analyze`, `#cancel-analysis`, `#start-summary`, `#cancel-summary`); `#suggest` stays as step 2's 重新建議; new ones are `#redo-source`, `#redo-units-changed`, `#redo-units-all`, `#redo-analysis`, `#to-summary`, `#start-speakers`, `#cancel-speakers`. `#restart-summary` and `#retry-summary` become the redo and start buttons of step 5; `#continue-analysis` and `#restart-analysis` go away.

5. **Step 2.** The card has one line: the speaker line (`#speakers-info`: turn points, turns, the turn model estimate), and `#unknown-marks` when a speaker is unknown. The classification line `#analyze-info` is shown only on step 4, and the model note `#speakers-note` is removed (the owner's choice). The footer `.step-foot` goes away. Step 2 never places turn points by itself: they come from step 1's speaker diarization. Its only model run is the turn model (speaker and kind of each turn, one request), which today is `suggest()`. So "開始建議" (`#start-speakers`, when the step is not done) and "重新建議" (`#suggest`, when it is done) both call the suggestions; "重新建議" keeps the user's turn points and kinds and does not find the candidates again. `askRedo('speakers')` now calls the suggestions in place of `runSplit()` (which cleared the marks and found the candidates again). `#save-status` stays in the card as a note.

6. **Cancel for step 2.** The suggestions run on the server inside one request (`POST /api/speakers` for the first run, `POST /api/runs/:id/speakers/suggest` for 重新建議). A closed page must not stop them: the existing rule is that the first speaker run still saves its result when the page goes away. So the routes do not use `request.signal`; each registers an `AbortController` per run (`src/lib/server/speaker-jobs.ts`), and "取消" calls `POST /api/runs/:id/speakers/cancel`, which aborts it. The turn model stops its batches, nothing is saved, and the page stops waiting. *Alternative:* stop on `request.signal`. Rejected during apply: it broke the "a client that gives up does not stop the search" rule.

7. **Step 5 keeps the public section intact.** `PolicySummary` gets a prop that hides its heading row when the step page draws its own header; the public website does not pass it and looks the same.

8. **Two redo buttons in step 3.** `POST /api/runs/:id/units` takes `mode`: `changed` (today's behavior: cut the turns with no saved units, which includes the turns that changed in step 2) and `all` (discard the saved units, then cut every turn). "切分變動的 N 輪" (`#redo-units-changed`) is shown when N > 0; "全部重新切分" (`#redo-units-all`) goes through `askRedo('units')` and its confirmation because it clears the later steps. Before the step has run, "開始切分" (`#start-units`) uses `changed`.

## Risks / Trade-offs

- [The header card on step 2 pushes the transcript down] → the card has at most two text lines and one row of buttons; the transcript keeps its own scroll box.
- [Estimates differ from the bill] → each line says "粗估"; the constants were checked against the measured runs, and a unit test pins them.
- [E2E tests find buttons by position or label] → ids stay where the job stays; tests that use the old labels, footer or heading rows are updated.
- [No way to start step 2 from zero] → a user who wants to drop all turn points removes them by hand; the owner chose one redo button that keeps them.

## Migration Plan

None. This is a UI change; no saved data changes.
