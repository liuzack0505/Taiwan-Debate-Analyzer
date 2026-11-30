## 1. Split

- [x] 1.1 Add `shared/camera.ts`, `shared/track-graph.ts`, `shared/text.ts`; `shared/explore.ts` keeps `paragraphs`, `unitAt`, `edgePath`, `placeCard`.
- [x] 1.2 Move `unitCard` and `CardField` into `client/analysis-view.ts`.
- [x] 1.3 Update the imports in the components, `explore-controller`, `analysis-view.ts` and `server/discussion-points.ts`.
- [x] 1.4 Split `test/explore.test.ts` into `explore`, `camera`, `track-graph`, `text` and `unit-card` tests (28 tests, unchanged).

## 2. Finish

- [x] 2.1 `AGENT.md`: rows for the new modules.
- [x] 2.2 `npm run check`, all Vitest and all e2e tests pass; the 38 bundles stay the same.
