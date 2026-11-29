## 1. The interface and the two adapters

- [x] 1.1 Create `src/lib/client/analysis-view.ts` with `ViewLabel`, `UnitCard`, `AnalysisView` and `liveView(app: LiveSource)` (design §1–2). It must not import `app.svelte.ts`.
- [x] 1.2 `shared/attacks.ts`: type `labels` as `ReadonlyMap<string, Pick<Label, 'target'>>` (both maps fit).
- [x] 1.3 AppState: add `app.unitsById` (`$derived`) and `app.view = liveView(this)`, and delete `app.exploreSource`.
- [x] 1.4 `src/public/lib/adapt.ts`: `toView` becomes `bundleView(bundle): AnalysisView`, with `labels` as `ViewLabel`s (no faked confidences or `functionProbs`), `eff` from the bundle, and today's public `card`. Delete the `View` loose fields and `explore`.
- [x] 1.5 Delete `src/lib/client/explore-source.ts`, and move its users to `AnalysisView`.

## 2. The contract test first

- [x] 2.1 Add `test/helpers/analysis-view.ts` with `viewOf(over)`, a plain `AnalysisView` with defaults for component tests.
- [x] 2.2 Add `test/components/analysis-view.test.ts` (design §5). One fixture run goes through `openRun` → `app.analysis` and `buildBundle` → `bundleView`, and the test checks equal units, `eff`, `labels`, section kinds, tracks, points, `attacks` for every candidate pair, the summary and the candidates.

## 3. Components take `analysis`

- [x] 3.1 `Composition`, `AttackMatrix` (optional `units`), `AttackDetails` and `Stats` take `analysis`. `Stats` uses `analysis.attacks(a, t, inView)`.
- [x] 3.2 `explore/AttackMode` takes `analysis`. `ExplorePage` takes `analysis` instead of `source`, renames its local `app` to `analysis`, and uses `analysis.attacks`.
- [x] 3.3 `PolicySummary` takes `analysis` (summary, candidates, units) and keeps `stale` / `editable` / `page` / `headless` / `onSeek`.
- [x] 3.4 `PointsTab` takes `analysis`, `onSeek`, `onRedo?` and `busy?`, and no longer imports `app`.
- [x] 3.5 Callers:
  - `Results` passes `analysis={app.view}` to `Stats` and `PointsTab` (with `onSeek` / `onRedo` / `busy`);
  - `SummaryStep` passes it to `PolicySummary`;
  - the explore route passes `analysis={app.view}`;
  - `PublicAnalysis` / `PublicExplore` pass `bundleView(bundle)`.
- [x] 3.6 Update the component tests (`attack-details`, `explore`, `explore-chain-review`, `points-tab`, `policy-summary`, `public-analysis`, `read-only`, `results-tabs`, `app-fixes`, `public-adapt`) to build one `analysis` value (`viewOf` or the adapters).
- [x] 3.7 Run `npm run check`; it must show only the `src/public/routes/+layout.svelte` error that is already on main.

## 4. Finish

- [x] 4.1 `AGENT.md`:
  - the explore-page paragraph (`analysis` prop, `app.analysis` live, `bundleView` fixed);
  - the component list (the `analysis` prop, and `PointsTab` callbacks);
  - remove `ExploreSource` / `exploreSource`.
- [x] 4.2 Run all Vitest and all e2e tests. Only the two failures already on main may remain (the `+layout.svelte` check error and the `public-home.test.ts` card link test).
- [x] 4.3 Rebuild every saved run's bundle with the scratchpad snapshot script and check that all 38 equal the last snapshot (`saved-run.json`).
