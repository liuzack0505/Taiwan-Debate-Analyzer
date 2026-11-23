## 1. Shared helpers

- [x] 1.1 `shared/explore.ts`: add `clampView` (section limits) and `graphView` (first view of a graph, move to a box); remove `chainRows`, `chainTree`, `chainView`
- [x] 1.2 `test/explore.test.ts`: tests for the new helpers; remove the tests of the removed helpers

## 2. Graph component

- [x] 2.1 `TrackGraph`: optional `fixed`, `onLayout`, `onLocate`, `playing`; the icon button on each box; no change for `PointsTab`
- [x] 2.2 Move the 「回應的是」 block of `PointsTab` to `RepliedUnits.svelte`; `points-tab.test.ts` stays green

## 3. Explore page

- [x] 3.1 `ExploreCanvas`: `bounds` property, clamp after pan, wheel and pinch
- [x] 3.2 `ChainMode`: the step 4 list, the title row with no buttons, 「回應的是」
- [x] 3.3 `ExplorePage`: `section` and `pointId` state, the graph section in the world, hide the section that is not in view, enter and leave the mode, box → transcript, transcript unit → box (220 ms wait), 回頭提, Escape, limits and 全部顯示 for the section in view, no follow in the graph, the playing box
- [x] 3.4 `ExplorePage`: remove the chain lines, the chain scope and the tree data; keep the attack lines and their card
- [x] 3.5 `ExploreMinimap`: the graph section (boxes, playing box)

## 4. Tests and documents

- [x] 4.1 Component tests: rewrite `explore.test.ts` (ChainMode), `explore-chain-review.test.ts`, `explore-point-scope.test.ts`, `public-explore.test.ts` for the new mode
- [x] 4.2 `e2e/explore.spec.ts`, `e2e/public.spec.ts`: new cases for the two sections; remove the cases of removed behaviour
- [x] 4.3 `AGENT.md` file map
- [x] 4.4 `npm run check`, `npm test`, `npm run test:e2e` are green; look at the page in the browser
