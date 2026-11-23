# Tasks

## 1. One width for the result tabs

- [x] 1.1 `app.css`: the padding of the page frame `.wrap` is 16 px in each window width; remove `--ptw` from `PointsTab.svelte`. Verify: an e2e check in `e2e/explore.spec.ts` at 1440 px reads the same width (1,168 px) and the same left edge for the three tabs, the same for the step card and the header; at 390 px the page has no sideways scroll.
- [x] 1.2 `PointsTab.svelte`: the column has a fixed height (the window minus the header) with the list and with the replied-to units, is 300 px wide, the gap 16 px, the padding of the graph card 16 px (760 px and wider only). Verify: the e2e check reads 300 px for `.pt-list`.

## 2. The text helpers

- [x] 2.1 `nearSpans(text, spans)` in `src/lib/shared/explore.ts` with tests in `test/explore.test.ts` for: a middle sentence, the first sentence, the last sentence, two marked parts, parts that touch, no span (full text). Verify: the tests pass.
- [x] 2.2 `shareHeights(natural, total)` in `src/lib/shared/explore.ts` with tests for: all fit, one short and one long, three units where two are long, total smaller than one line. Verify: the tests pass.

## 3. The graph

- [x] 3.1 `TrackGraph.svelte`: remove the strip (`.tg-ctx`, `held`, `away`, `quote`, `goTo`, `release`, `flash`, the Escape handler, the scroll and resize listeners that only the strip used) and its styles. Verify: `grep -n "tg-ctx\|replied-strip" src` gives no result; the strip tests are removed from `test/components/points-tab.test.ts` and `e2e/explore.spec.ts`.
- [x] 3.2 `TrackGraph.svelte`: the prop `onReplied`; the pointer handlers act only for a mouse; a folded box always starts at the start of its text. Verify: component tests check that `onReplied` gets the units of a box hover (all parents) and of a line hover (one), an empty list on leave, nothing for a touch pointer, and that a folded box keeps its first words while a sentence far down is marked.

## 4. The column

- [x] 4.1 `PointsTab.svelte`: while `onReplied` gives units, the column shows 「回應的是」 and each unit (dot, name, time, `nearSpans` text with `<mark>`), and the list is `hidden`; else the list shows. Heights by `shareHeights` with a line clamp. Verify: component tests check the content for one unit, two units, a reply with no span (full text), that the list comes back with its scroll position, and that a box with no parent keeps the list.
- [x] 4.2 e2e in `e2e/explore.spec.ts` (the step 4 part): hover a reply box → `#replied-units` is visible and `#point-list` is hidden; move away → the list is visible in the next frame; the graph boxes have the same positions before and during the hover. Verify: `npm run test:e2e` passes.

## 5. Documents

- [x] 5.1 `README.md`, `README.en.md`: the 討論點 tab text (the column shows the replied-to words on hover; no strip). `AGENT.md`: the entries of `PointsTab`, `TrackGraph`, `explore.ts`, `Results` and `app.css`. Verify: `grep -n "replied-strip\|tg-ctx\|1800" AGENT.md README.md README.en.md` gives no result.

## 6. Integration

- [x] 6.1 Run `npm run check`, `npm test` and `npm run test:e2e`. Verify: no error and no failed test.
- [x] 6.2 Open a run with real points in the app at 1440 px and at 1024 px, hover boxes and lines, and take screenshots of the list state and the replied-to state. Verify: the screenshots show the same frame for the three tabs and the replied-to units in the column.
