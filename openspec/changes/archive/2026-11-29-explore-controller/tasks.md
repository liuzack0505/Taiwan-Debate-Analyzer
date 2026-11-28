## 1. Shared selection rules

- [x] 1.1 Add `src/lib/shared/selection.ts` (design §1) and `test/selection.test.ts`.
- [x] 1.2 Use it in `Stats` (`cellOrFirst`, `clampIndex`), `AttackDetails` (`stepIndex` stop), `AttackMode` (`stepIndex` wrap) and `ConclusionMode` (`clampIndex`).

## 2. The controller

- [x] 2.1 Add `src/lib/client/explore-controller.svelte.ts` (design §2). It imports no component and not `app.svelte.ts`.
- [x] 2.2 `ExplorePage` creates it with an `ExploreIO` and keeps the camera, measuring, cards, the mini-map and the graph hand-off. The page's selection state and handlers go.
- [x] 2.3 `ConclusionMode` takes `cand`, `dir`, `idea`, `onCand` and `onDir` (design §3). Update `test/components/explore.test.ts`.
- [x] 2.4 Add `test/components/explore-controller.test.ts` with a fake `ExploreIO` and fake timers. It covers the mode changes (the graph and leaving it), cancel, clicks in the chains mode (the wait, double click, the current point first), the idea and attack steps (wrap), an emptied cell, `locate`, play de-duplication, follow, and the conclusion candidate and direction.

## 3. Finish

- [x] 3.1 AGENT.md: the explore-page paragraph (the controller and the rules module) and the file map.
- [x] 3.2 `npm run check`, all Vitest and all e2e tests: only the two failures already on main may remain.
