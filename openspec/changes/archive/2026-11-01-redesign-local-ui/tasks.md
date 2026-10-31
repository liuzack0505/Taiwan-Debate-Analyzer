# Tasks

## 1. Style and header

- [x] 1.1 Replace the color, radius and font variables in `src/lib/styles/app.css` with the tokens in design.md, drop the serif web font from `src/app.html`, and add `test/style-contrast.test.ts` that reads the token pairs and checks body text at least 4.5:1 and large text and controls at least 3:1; `npm test` passes
- [x] 1.2 Replace the masthead, the mode text and the footer in `src/routes/+layout.svelte` with a slim header (brand "Debate Analyzer" linking to `/`), remove `modeText` and `modeClass` from `app.svelte.ts`, and add a component test that the header shows the brand and no "Jev" status text; `npm test` and `npm run check` pass
- [x] 1.3 Restyle the shared pieces (buttons, fields, chips, cards, focus ring) with the new tokens and check the home, a run and the results at 1440 px and 375 px with screenshots: no sideways page scroll and a visible focus ring on every control

## 2. Step model

- [x] 2.1 Add `stepStates(runSummary)` and the five step definitions to `src/lib/client/util.ts` (mapping and overlays as in design.md) and rename the labels to "speaker segmentation" and "sentence classification"; add `test/steps.test.ts` covering done, open, todo, running, failed and "results done when analysis is done"
- [x] 2.2 Add the open step and `defaultStep(run)` to `app.svelte.ts`, read `?step=` with a fallback for unknown values, and write it back to the address when the user changes step; unit tests cover first-not-done, all-done and unknown value
- [x] 2.3 Replace the old name of the second step everywhere in `src` (search for `誰在說話` and the old step titles) and verify the search finds nothing left

## 3. Home page

- [x] 3.1 Add `HomeForm.svelte` (URL field, submit, sample link) that refuses an empty or invalid URL on the page and otherwise opens `/new?url=<encoded>`; component test covers empty, invalid and valid URL
- [x] 3.2 Add `RunTile.svelte` and the tile grid on `/` (thumbnail with neutral fallback, title, candidates, five progress marks from `stepStates`, time, unreadable tile); component tests cover the facts, the fallback and the unreadable tile
- [x] 3.3 Make `src/routes/+page.svelte` show the form and the tiles with the empty-state line, delete `RunList.svelte`, and update `e2e/runs.spec.ts`: tiles list newest first and a click opens `/runs/<id>`; the spec passes

## 4. New analysis page

- [x] 4.1 Add `src/routes/new/+page.svelte`: redirect to `/` without a valid `url`, call `findCandidates()` once when it opens (no start button), and show the video card, the candidate editor with "find again", the reference transcript field and the start button (offered after the search ends) using the existing `pre`, `url` and `reference` state; component test covers the redirect and the single call
- [x] 4.2 Update `e2e/source.spec.ts` and the helpers in `e2e/support.ts` for the flow home, `/new`, candidates found by themselves, confirm, start, `/runs/<id>`, keeping the existing control ids; the spec passes, including the reload of `/new?url=…` showing the same URL and no run

## 5. Step banner and views

- [x] 5.1 Add `StepBanner.svelte` (five buttons, state circles, running and failed marks, no state text, redo buttons on done steps except results) driven by `stepStates` and handlers; component tests cover each state, the absence of state words and the redo buttons
- [x] 5.2 Add the confirmation helper for redo (later step done, or video source) and wire the redo handlers to the existing actions; component tests cover confirm, cancel, no-question for the summary, and the video source question
- [x] 5.3 Rewrite `Workspace.svelte` as a switch on the open step with the banner on top: `source` (read-only source summary with progress and cancel for a run), `speakers`, `analysis` (take over "continue" and "restart from batch 1" from the run bar), and `results` (the summary step scrolls to the policy summary); remove the run bar and its CSS
- [x] 5.4 Update `src/routes/runs/[id]/+page.svelte` for `?step=` and the default step, and make the not-found error page link to `/`; update `e2e/analysis.spec.ts`, `e2e/speakers.spec.ts`, `e2e/summary.spec.ts`, `e2e/player.spec.ts` and `e2e/old-runs.spec.ts` for the banner and the per-step views; all specs pass
- [x] 5.5 Add an e2e test that a failed step shows its error text in the step view now that the connection status text is gone

## 6. Attack details

- [x] 6.1 Add `src/lib/shared/attacks.ts` with `attackPairs(...)` and `test/attacks.test.ts` covering time order, one reply, two replies, no reply, empty pair and manual category corrections
- [x] 6.2 Add `AttackDetails.svelte` and make the matrix cells in `Stats.svelte` controls (disabled for zero and for the diagonal, selected mark, first cell with attacks selected at start); the panel shows one attack with its replies, the counter, previous and next buttons, arrow keys, a fixed minimum height, times that call `onSeek`, and no video move when paging; component tests cover select, empty cell, paging, buttons disabled at the ends, reset on another cell, seek, and update after a correction
- [x] 6.3 Restyle the results view (composition cards, matrix, policy summary, sentence list, export buttons) with the new tokens and keep the candidate profile as it is; check with screenshots and run `test/components/read-only.test.ts` to confirm the read-only use still passes

## 7. Docs and final checks

- [x] 7.1 Update `AGENT.md`, `README.md` and `README.en.md` for the new pages, the step banner, the `?step=` address and the `/new` address; verify every command and path they name still exists
- [x] 7.2 Run `npm run check`, `npm test` and `npm run test:e2e` and confirm all pass; open the home, `/new`, a run on each step and the results at 1440 px and 375 px and confirm they match the mockup

## 8. Match the reviewed design

- [x] 8.1 Rebuild `src/lib/styles/app.css` from the design's values, switch the candidate colors to the design's, and add the home page parts (`HowSteps`, the note, the play mark on tiles, the design's one-line subtitle); verify `test/components/home.test.ts` and `test/style-contrast.test.ts` pass and the home page matches the design in a browser
- [x] 8.2 Rebuild the new analysis page and speaker segmentation to the design (back link, status pill, candidate rows, chips with speaking time, timeline with axis, 換人點 card, transcript card, footer with "開始分析"), removing the hints, legend, notes and meta line that the design does not have; verify `e2e/source.spec.ts`, `e2e/speakers.spec.ts` and `e2e/old-runs.spec.ts` pass
- [x] 8.3 Rebuild the results to the design (header with downloads, low-confidence notice, composition cards, matrix and panel, sentence list with filter pills, "show more" and five columns, the category as a pill with a dropdown); remove the candidate profile, the extra columns, the cited-sentence toggles and the video; verify `test/components/read-only.test.ts`, `test/components/policy-summary.test.ts`, `e2e/analysis.spec.ts` and `e2e/summary.spec.ts` pass
- [x] 8.4 Make the times in the results open the speaker segmentation view at that sentence and seek the video (`app.openAt`); verify the attack-panel test in `e2e/steps.spec.ts` passes

- [x] 8.5 Move the policy summary out of the results into its own step view (`SummaryStep`) and show a gate message until the analysis is done; verify `e2e/summary.spec.ts`, `e2e/steps.spec.ts` and `e2e/analysis.spec.ts` pass

## 9. Merge sentence classification and the results

- [x] 9.1 In `src/lib/client/util.ts` make `STEP_IDS` the four recorded steps (remove `results` and the derived "results is done when analysis is done" state), make `parseStep` read the old value `results` as `analysis`, and make `defaultStep` the first step that is not done, else the last step (summary); update `test/steps.test.ts`, `test/components/step-banner.test.ts` and `test/components/app-steps.test.ts` for four steps, the alias and the new default (all done opens the summary); `npm test` passes
- [x] 9.2 Make the home page four steps: `HowSteps` shows four cards and `RunTile` shows four marks (they follow `stepStates`); update `test/components/home.test.ts` (four marks, the status text) and check the home page against the design in a browser
- [x] 9.3 Merge the pages: `Workspace` shows `AnalysisPanel` with `Results` below it when there are labels (also partial ones), drops the `results` step and its gate message and keeps the gate for the policy summary; `AnalysisPanel` takes the page title 逐句分類 and the download buttons move into the merged page header; `Results` loses its own title; verify with an e2e test that a run watched from the speaker step to the end moves on to the policy summary and that the sentence classification page then shows the controls and the results together
- [x] 9.4 Update `e2e/analysis.spec.ts`, `e2e/steps.spec.ts`, `e2e/summary.spec.ts`, `e2e/speakers.spec.ts`, `e2e/old-runs.spec.ts` and `e2e/runs.spec.ts` (no `[data-step="results"]` any more, four banner circles, an old `?step=results` address opens the merged step, a finished run opens on the policy summary and the results are on step 3); all specs pass
- [x] 9.5 Update `AGENT.md`, `README.md` and `README.en.md` (four steps, one page for classification and results) and run `npm run check`, `npm test` and `npm run test:e2e`; all pass, and `openspec validate redesign-local-ui --strict` passes

## 10. Candidate card in step 1 of a saved run

- [x] 10.1 Add `SavedCandidates.svelte` (rows, add, find again, host, read-only for the sample) and `EditConfirm.svelte` (shared with speaker segmentation) to the video source view of a saved run; verify the two new tests in `e2e/speakers.spec.ts` pass

## Workflow follow-up

- Archive the change after review with `/opsx:archive`.
- The settings page, with the link in the header, and the public read-only site are separate changes.
