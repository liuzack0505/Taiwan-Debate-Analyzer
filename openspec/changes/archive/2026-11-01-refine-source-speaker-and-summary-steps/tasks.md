# Tasks

All tasks are done; this change records work that is already in the working tree.

## 1. Step 1: video source

- [x] 1.1 Remove speaker labels from the reference transcript only when the words before the colon are a confirmed candidate or the moderator (`parseReference(raw, isName)`); tests in `test/reference.test.ts`
- [x] 1.2 Fill candidate numbers by themselves and move them with the order when a row is dragged (`shared/candidates.ts`, `RowDrag`); tests and e2e on both pages
- [x] 1.3 Keep the video id and the title from the start of a new run; show the title on the new analysis page; tests and e2e
- [x] 1.4 Show the reference transcript card and the candidate card in step 1 of a saved run, locked during the transcription and editable otherwise; redo uses the text in the field and an empty field removes the saved reference (`GET /api/runs/:id` returns `reference`); tests and e2e
- [x] 1.5 Watch a redone transcription on the open page, then find the candidates and the suggested turn points again; e2e

## 2. Step 2 and the analysis page

- [x] 2.1 Remove the turn point side card and the actions behind it; the suggested points stay in the transcript; e2e
- [x] 2.2 Show only the cancel button while the analysis runs; e2e
- [x] 2.3 Clear the results of the later steps on the page when a step is redone or an edit invalidates them; e2e

## 3. Policy summary

- [x] 3.1 Make the summary for up to `SUMMARY_CONCURRENCY` candidates at the same time; tests for the order, the failure of one candidate, cancel and reset

## 4. Specs, docs and checks

- [x] 4.1 Write the delta specs for `app-shell`, `speaker-identification`, `transcript-source` and `policy-summary`
- [x] 4.2 Update `AGENT.md`, both READMEs and `.env.example`; `npm run check`, `npm test` and `npm run test:e2e` pass; `openspec validate refine-source-speaker-and-summary-steps --strict` passes
