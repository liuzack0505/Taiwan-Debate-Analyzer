# Tasks

## 1. Shared model

- [x] 1.1 Add the `Point` type (`{ id, title, units }`) to `shared/types.ts` and `effPoints` + `pointChains` to `shared/exchanges.ts` (corrections applied, units by time, parents only inside the point, `title` on the chain); add `pointsOf(points)` (unit id → point ids); verify with new cases in `test/exchanges.test.ts` (add to a second point, take out of one of two points, take out of all, add a unit that had none, emptied point keeps its id, parent in another point is not in `parent`)
- [x] 1.2 Extend `shared/label-edits.ts`: `points` (list of point ids, `[]` for none) on unit keys, `title` on point keys (`p\d+`), `trimEdit` (model list of the unit, order does not matter), `trimPointTitle`, `parseEdits`; verify with `test/label-edits.test.ts` (kept, trimmed when equal to the model, unknown value refused)
- [x] 1.3 Change `shared/explore.ts`: `chainTree` starts at every unit with no parent in the chain (time order), `chainRows` gives the title, `movedOutOf` replaces `unlinkedFrom`; verify with `test/explore.test.ts` (several roots, verdict placement unchanged)

## 2. Find the points on the server

- [x] 2.1 Write `server/discussion-points.ts` (`POINT_SYSTEM`, `buildPointMessages`, `validatePoints`, `findPoints` with one retry, `POINT_REQUEST`, `deps.chatFn`) and `test/discussion-points.test.ts` (each check rule, a unit in two points is kept in both, a unit twice in one point counts once, retry message, valid parts kept, ids in time order, cost summed, cancel)
- [x] 2.2 Add `mockPoints` to `server/mock.ts` (one point for each chain of `buildChains`, title from the first unit) and verify with a test on the sample fixture
- [x] 2.3 Add the point pass to `server/analysis.ts` after the links: progress phase `points`, saved `points`, cost in `meta.linkCost`, continue only when `points` is missing, `replies` mode clears `points` and the `points` / `title` corrections, redo after a section change; verify with new cases in `test/analysis-replies.test.ts` and `test/analysis-exchanges.test.ts`
- [x] 2.4 Make `PUT /api/runs/:id/overrides` refuse a `points` list with an id that the analysis does not have or with the same id twice, and a `title` on an unknown point; return `points` in `GET /api/runs/:id`; verify with `test/runs-server.test.ts`
- [x] 2.5 Add the point request to `linkEstimate` (`shared/estimates.ts`), the `LINK_MODEL` description (`server/settings.ts`) and the OpenRouter note on the home page; verify with `test/estimates.test.ts` (about US$0.07 for 29,000 characters and 42 turns)
- [x] 2.6 Write `scripts/measure-points.ts` (prints the points of a run with the app code; `--model`, `--run`); run it on run `46c98b66`, tune the sub-question rule and the several-points rule of the prompt until the 都更 media question is cut by sub-question, each point reads as one thing, and the units in two points or more (the script prints them) really speak about each of their points; record the prompt versions, counts, cost and time in a new section of `experiment.md`

## 3. Page state and step 4 tabs

- [x] 3.1 Add `points`, `viewPoints`, `pointChains`, `unitPoints`, `setPoints(unitId, ids)`, `restorePoints`, `setPointTitle`, `resultsTab` (read from and written to `?tab=`) to `client/app.svelte.ts`, load and clear `points` with `replies`, show the `points` progress text; verify with `test/components/points-tab.test.ts`, `test/components/results-tabs.test.ts` and `test/components/export.test.ts` (they use the real app state)
- [x] 3.2 Move the verdict chip and legend from `explore/ChainMode.svelte` to `components/VerdictChip.svelte` (menu when `onVerdict` is given, text when not); verify that `test/components/explore-chain-review.test.ts` still finds the read-only chips after 4.1
- [x] 3.3 Put the results in three tabs in `Results.svelte` (tablist with arrow keys, notices above, 「只看這 N 句」 opens 單位); verify with a new `test/components/results-tabs.test.ts` and update `e2e/analysis.spec.ts`
- [x] 3.4 Write `components/PointsTab.svelte` (list, selected point as a tree, title edit, the 「討論點 N」 checklist on each row, 「不在討論點的單位」, moved-out list, 已修改 / 復原, sticky undo notice, 「這不是回應」, verdict menus, hint and legend, empty state, phone layout in `app.css`); verify with a new `test/components/points-tab.test.ts` (each scenario of the `discussion-points` spec for the tab) and an e2e case in `e2e/analysis.spec.ts` at desktop and phone width
- [x] 3.5 Add the 討論點 column to the CSV (the titles of the points of the unit, joined with 「；」) and the `points` list to the JSON of `client/export.ts`; verify with `test/components/export.test.ts`

## 4. Explore page and public site

- [x] 4.1 Change `client/explore-source.ts`: add `points` (points with two units or more, as chains with a title), remove `edit` and `ExploreEdit`; give them in `app.exploreSource`; put the effective points in the bundle (`shared/publish.ts`) and in the source of `src/public/lib/adapt.ts`; verify with `test/publish.test.ts`, `test/public-adapt.test.ts` and `test/components/explore-chain-review.test.ts`
- [x] 4.2 Make `explore/ChainMode.svelte` and `ExplorePage.svelte` read `source.points`: title in the card and the list, no unlink / restore / verdict / undo props, no link to step 4, tab label 討論點 in `ExplorePanel.svelte`; rewrite `test/components/explore-chain-review.test.ts` as read-only checks and update `test/components/explore.test.ts`, `test/components/public-explore.test.ts`, `e2e/explore.spec.ts` and `e2e/public.spec.ts`
- [x] 4.3 Add the unit scope to `ExplorePage.svelte` and `ChainMode.svelte`: a click on a canvas unit sets `scopeUnit`, the row 「‹ position ›」 then steps through only the points of that unit (line 「這個單位的討論點」, title only when the unit has one point, selected point kept when the unit is in it), and all points when no unit is chosen; verify with a new `test/components/explore-point-scope.test.ts` (each scenario of the `debate-explorer` delta for the scope) and a case in `e2e/explore.spec.ts` at desktop and phone width

## 5. Documents and integration

- [x] 5.1 Update `AGENT.md` (file map rows, data flow, `analysis.json` and `edits` shapes, front-end conventions for the tabs and the read-only explore mode), `README.md` and `README.en.md` (the new pass and its cost); verify that every file and function they name exists
- [x] 5.2 Run `npm run check`, `npm test` and `npm run test:e2e`; all pass
- [x] 5.3 (done with Playwright in mock mode, `e2e/explore.spec.ts` "discussion points", and with screenshots of the real run on the dev server; not in the owner's Chrome) Run `npm run build && npm start` in mock mode: load 範例資料, 開始分析, open the three tabs, check a second point for a unit, uncheck a point, change a title, undo, open the explore page, click a unit that is in two points and step with the arrows; no console errors at desktop and phone width (checked in Chrome)
- [x] 5.4 On run `46c98b66` press 「只重做回應分析」 and read every point in the 討論點 tab and in the explore page; note what is still wrong in `experiment.md`

## Workflow follow-up

- The owner reviews the result before the commit (commit message rule in `AGENT.md`).
- Archive the change after the review.
