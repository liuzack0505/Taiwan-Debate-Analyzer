## Why

The app and the public site show the same analysis through the same components, but they hand it over in three shapes:

- **`ExploreSource`** (`src/lib/client/explore-source.ts`) covers only the explore page. The app passes `app.exploreSource` (getters), and the public site passes `toView(bundle).explore`.
- **Loose props everywhere else.** `Stats`, `Composition`, `AttackMatrix`, `AttackMode` and `PolicySummary` take 4–10 separate props (`sentences`, `labels`, `eff`, `cands`, `who`, `L`, `sections`, `repliesTo`…). They are wired by hand in `Results`, `SummaryStep`, `ExplorePage` and `PublicAnalysis`.
- **`app` itself.** `PointsTab` imports `app`, so the public site cannot use it.

The public adapter (`src/public/lib/adapt.ts`) fills every confidence with `1` and `functionProbs` with `{}`, only because the components ask for a full `Label`. `labels.get(id).function` is the model's answer in the app but the effective category in the bundle. No test checks that the two sites compute the same categories, attacks, sections or points from the same analysis.

## What Changes

- **One `AnalysisView` interface** in `src/lib/client/analysis-view.ts`: units without skipped content, `byId`, sections, candidates, `who`, `L`, `eff`, `labels` (only `topic`, `target`, `defenseType`), `exchanges`, `points`, `summary`, `videoId`, `card(id)` and `attacks(attacker, target)`. `ExploreSource` and its file are deleted.
- **Two adapters.**
  - `liveView(app)`: getters over AppState, so the view stays reactive (it replaces `app.exploreSource`).
  - `bundleView(bundle)`: in `adapt.ts`, with no faked fields.
- **One prop, `analysis`.** It is used by `Stats`, `Composition`, `AttackMatrix`, `AttackDetails`, `AttackMode`, `PolicySummary`, `PointsTab` and `ExplorePage`.
  - `PointsTab` reports its two app actions through `onSeek` / `onRedo` and no longer imports `app`.
  - `PolicySummary` keeps its app-only props (`stale`, `onSeek`, `page`, `headless`, `editable`).
- **A contract test.** One fixture run goes through the app (`openRun` → `liveView`) and through `buildBundle` → `bundleView`. Both views must give the same units, categories, topics, sections, tracks, points, attack pairs and summary.
- **No user-visible change.** Each site keeps its own hover card (`card(id)`), as the `debate-explorer` and `public-site` specs say.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor; pages, texts and published bundles stay the same. The change sets `skip_specs: true`.

## Impact

- **Code:**
  - new `src/lib/client/analysis-view.ts`;
  - deleted `src/lib/client/explore-source.ts`;
  - changed `src/lib/client/app.svelte.ts` (`app.analysis` instead of `app.exploreSource`) and `src/public/lib/adapt.ts`;
  - changed components `Stats`, `Composition`, `AttackMatrix`, `AttackDetails`, `PolicySummary`, `PointsTab`, `explore/ExplorePage`, `explore/AttackMode`, and the callers `Results`, `SummaryStep`, `PublicAnalysis`, `PublicExplore` and `src/routes/runs/[id]/explore/+page.svelte`;
  - `shared/attacks.ts` types take the narrower labels.
- **Out of scope:** `SentenceList` (app-only, needs model confidences and editing), `client/export.ts` (needs model answers and the skipped units), and publishing sections for runs without links (bundle v7).
- **Tests:**
  - new `test/components/analysis-view.test.ts` (the contract test);
  - component tests that build the loose props now build one `analysis` value;
  - `public-build.test` keeps checking that the public bundle does not import AppState;
  - every existing Vitest and e2e test stays green.
- **Docs:** `AGENT.md` (the explore-page and component sections).
