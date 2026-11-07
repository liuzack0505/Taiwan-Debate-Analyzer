# Tasks

## 1. Pure logic

- [x] 1.1 Add `src/lib/shared/explore.ts` with `paragraphs(units, sections)` (turns of consecutive units of one speaker, with a section heading at each section start), `chainRows(chains, units, judgmentOf)` (time, speaker, first words of about 20 characters, size, verdict of a judged first unit) and `edgeDetail(child, parent, ...)` (user-changed reply, defense link, answer verdict and non-reply type, follow-up kind, using the effective values). Verify with unit tests in `test/explore.test.ts`, including a branching chain and an edited verdict.
- [x] 1.2 Add the view maths `fitView`, `zoomAt` (keeps the point under the pointer, clamps the scale) and `centerOn` (readable scale of at least 0.9) to the same module. Verify with unit tests for the clamping and for the point staying fixed.

## 2. Route and layout

- [x] 2.1 Add `src/routes/runs/[id]/explore/+page.ts` and `+page.svelte`: load the run like the run page, open it in `app`, set `app.view = 'explore'`; show a message and a back link when the analysis is not done. Add `'explore'` to the view type. Verify with `npm run check`.
- [x] 2.2 Make the root layout skip `SiteHeader`, `Workspace` and the `.wrap` container on the explore page, and add the 「探索」 button to step 5's header card (`SummaryStep.svelte`, where 下一步 is in the other steps) (link to `/runs/<id>/explore`). Verify in a component or e2e test that the button links there and that the explore page has no site header.

## 3. Canvas

- [x] 3.1 Add `ExploreCanvas.svelte`: viewport and world with pan by drag and wheel, zoom by Ctrl/⌘ + wheel and pinch around the pointer, buttons for zoom in, zoom out and 「全部顯示」, animated moves, `will-change` only while moving. Verify by hand and with an e2e test that 「全部顯示」 shows the article, the statistics and the conclusion.
- [x] 3.2 Add `ExploreArticle.svelte`: the paragraphs with speaker name and colour, time, section headings, and units as clickable spans marked by category colour (no mark for non-candidates). Verify with a component test on a small run: the paragraph split, the headings and the marks.
- [x] 3.3 Put the category statistics and the exchange counts above the article (reuse `Stats` and `Exchanges` where possible) and the conclusion cards to the right (or a 「還沒有結論」 note). Verify with a component test for a run with and without a summary.
- [x] 3.4 Measure unit and paragraph boxes in world coordinates after layout, on `document.fonts.ready` and on resize. Verify that the measured boxes match the spans in an e2e test (the line end is at the unit).

## 4. Chains

- [x] 4.1 Add `ChainPanel.svelte`: the chain rows, previous and next buttons, the expanded unit list of the selected chain, and a 「沒有分析回應鏈」 note when there are no links. Clicking a unit row moves the canvas to that unit and focuses it. Verify with a component test (rows, next and previous, expanded list).
- [x] 4.2 Selection: clicking a unit in a chain selects that chain; selection highlights its units, fades the rest and moves the canvas; Escape or a click on empty canvas clears it. Verify with an e2e test.
- [x] 4.3 Add the line layer: curved lines through the left margin for each unit of the selected chain to its parent, with wide hover paths that can be focused. Verify with an e2e test that a chain of n units draws n − 1 lines.
- [x] 4.4 Add the hover card from `edgeDetail`: both units, the connection kind and its details, shown near the pointer and on focus, hidden on leave. Verify with an e2e test on a mock run that hovering a line shows the verdict.

## 5. Mini-map and conclusion links

- [x] 5.1 Add `ExploreMinimap.svelte`: paragraph bars, section bands, the visible frame, marks of the selected units; click and drag move the canvas. Verify with an e2e test that a click on the lower half of the map moves the view down.
- [x] 5.2 Conclusion links: clicking an idea selects it (and clears a chain), highlights its existing source units, draws lines from the card to them, moves to the first one, and offers previous and next source buttons. Verify with an e2e test on a run with a summary.

## 6. Finish

- [x] 6.1 Update `README.md`, `README.en.md` and `AGENT.md` (the new page and the components). Run `npm run check`, `npm test` and `npm run test:e2e`; all pass. Take screenshots of the page on a real run and compare them with this design.

## Workflow follow-up

- Archive the change with `/opsx:archive` after review.
