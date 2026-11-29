## Context

See proposal.md for the reasons. The current wiring:

- **`ExploreSource`** has `sentences, sections, cands, who, L, eff, viewLabels, exchanges, points (PointChain[] | null), summary, videoId, card`.
  - `app.exploreSource` is getters over AppState; its `sentences` are `app.exploreUnits` (no skipped units, since step 0).
  - `toView(bundle).explore` is built once from the bundle.
- **`toView(bundle)`** also returns loose fields (`cands, who, L, sentences, labels, eff, sections, exchanges, summary`) for `PublicAnalysis`. Its `labels` are full `Label`s with faked confidences, so `labels.get(id).function` is the effective category there.
- **Component props that come from the analysis:**
  - `Stats`: `sentences, labels, eff, repliesTo, cands, who, L, sections` (+ `onSeek`, `intro`). It filters the units by section, then passes the subset to `AttackMatrix` and to `attackPairs`.
  - `Composition`: `sentences, labels, eff, cands, who, L, sections` (+ `filter`, `bind:only`).
  - `AttackMatrix`: `sentences, labels, eff, cands, who` (+ `selected`, `onCell`).
  - `AttackDetails`: `who, labels, eff, L` (+ `attacker`, `target`, `items`, `index`, `onIndex`, `onSeek`).
  - `AttackMode`: `sentences, labels, eff, L, cands, who` (+ UI state and callbacks).
  - `PolicySummary`: `summary, cands, sentences` (+ `stale`, `editable`, `page`, `headless`, `onSeek`).
  - `PointsTab` reads `app.pointChains`, `app.sentences`, `app.who`, `app.points`, `app.seek` and `app.jobs.analysis`.
- **What they read from `labels`:** `topic` (Composition), `target` (`shared/attacks.ts`) and `defenseType` (AttackDetails). The category always comes from `eff`. Nothing in these components reads a confidence or `function` from `labels` (checked with grep).
- **The units.** `app.sentences` includes skipped units (speaker `'trimmed'`) and the bundle's do not. Every consumer above counts only candidate units or cites candidate units, so leaving skipped units out of the view changes no number. The contract test checks this.

## Goals / Non-Goals

**Goals:**
- One value, `analysis: AnalysisView`, carries everything these components read from an analysis.
- Each site builds it with one adapter, and a contract test checks that both adapters agree.
- No component that takes `analysis` imports `app`.

**Non-Goals:**
- No change to what either site shows (texts, cards, numbers, layout).
- `SentenceList`, the downloads (`export.ts`) and bundle v7 stay as they are.
- `PointsTab` is not added to the public site.
- AppState's own state is not split (candidate 6).

## Decisions

### 1. The interface

```ts
// src/lib/client/analysis-view.ts — must not import AppState (public-build.test)
export type ViewLabel = Pick<Label, 'topic' | 'target' | 'defenseType'>;
export interface UnitCard { fn: CardField; topic: CardField }
export interface AnalysisView {
  units: Sentence[];                          // by time, no skipped content
  byId: ReadonlyMap<string, Sentence>;
  sections: Section[] | null;
  cands: Who[];
  who(id: string): Who;
  L(kind: string, key: string): string;
  eff(id: string): string | undefined;        // the category: user fix, else the model
  labels: ReadonlyMap<string, ViewLabel>;     // topic, target, defense type (edits applied)
  exchanges: ExchangeView;
  points: PointChain[] | null;
  summary: SummaryFile | null;
  videoId: string;
  card(id: string): UnitCard | null;          // each site's own hover card
  attacks(attacker: string, target: string, units?: Sentence[]): AttackItem[];
}
```

- `attacks` wraps `attackPairs({ sentences: units ?? view.units, labels, eff, repliesTo: exchanges.repliesTo, ... })`. The two call sites (`Stats`, `ExplorePage`) stop wiring it by hand. `units` lets `Stats` pass its section subset.
- `shared/attacks.ts` takes `ReadonlyMap<string, Pick<Label, 'target'>>`, so both `Label` and `ViewLabel` maps fit.
- **Alternative:** keep `ExploreSource` and add a second interface for statistics. Rejected, because two interfaces for one analysis is the problem being solved.

### 2. The app adapter: getters

```ts
export function liveView(app: LiveSource): AnalysisView   // LiveSource: the AppState fields it reads, as a structural type
```

- The adapter forwards to AppState through getters (`get units() { return app.exploreUnits }`, `labels` → `app.viewLabels`, `points` → `app.points ? app.pointChains : null`).
- `card` is today's `unitCard(...)`. `byId` and `attacks` read through `$derived` values that AppState already has or gains (`app.unitsById`).
- AppState exposes it once as `app.analysis` (`app.view` is already the current page). `app.exploreSource` goes.
- `LiveSource` is a structural type (`Pick` of the fields), so `analysis-view.ts` never imports `app.svelte.ts`.
- **Alternative:** a pure `buildView(files)`. Rejected: every override would rebuild the maps and point chains, so a selected box (an object identity) would be lost.

### 3. The public adapter: no faked fields

- `toView(bundle)` becomes `bundleView(bundle): AnalysisView`.
- `labels` maps each unit to `{ topic, target, defenseType }` from the bundle. `eff(id)` is `bundle.labels[id]?.function`.
- `card` is today's public card (`sure` → `conf` / `rechecked`).
- The loose fields of `View` go; `PublicAnalysis` and `PublicExplore` take `view` directly.
- `adapt.ts` stays the only place that knows the bundle's format.

### 4. The components

- **`Stats`, `Composition`, `AttackMatrix`, `AttackDetails` and `AttackMode`** take `analysis` instead of the analysis props. `Stats` keeps `intro` and `onSeek`. Composition keeps `filter` and `bind:only`. `AttackMatrix` takes an optional `units` (the section subset from `Stats`). Their UI props (`selected`, `onCell`, `items`, `index`, `cell`, …) stay.
- **`PolicySummary`** takes `analysis` (summary, candidates, units) and keeps `stale`, `editable`, `page`, `headless` and `onSeek`.
- **`PointsTab`** takes `analysis`, `onSeek` and `onRedo?`.
  - The 「只重做交鋒分析」 button is shown only with `onRedo`, and is disabled with a `busy` prop that `Results` passes (`app.jobs.analysis.running`).
  - It reads `analysis.points` (chains) and `analysis.units`. Its "not analysed yet" notice reads `analysis.points === null`, as `app.points` did.
- **`ExplorePage`** takes `analysis` instead of `source`. Inside, `app.` reads become `analysis.` (the local name `app` goes, which makes the file honest about not using AppState).

### 5. The contract test

- `test/components/analysis-view.test.ts` builds one fixture run with:
  - skipped content, a moderator, two candidates, attacks with replies, a user override and an edit, sections, links, points and a summary.
- It checks the run through two paths:
  - **app:** `new AppState()`, `openRun(id, g)`, `app.analysis`;
  - **public:** `runBundle(id, analysedRun(saved))`, then `bundleView(bundle)`. `runBundle` is the pure part of the server's `bundleOf`, moved to `shared/publish.ts`, so the test uses the real publish path without loading `runs.ts`.
- The two views must have equal values for:
  - `units` (id, speaker, text, times);
  - `eff` and `labels` for every unit;
  - `sections`, and `exchanges.tracks()`;
  - `points` (ids, titles, units, parent/layer);
  - `attacks(a, t)` for every pair of candidates (attack ids and reply ids);
  - `summary` (ids, directions, idea texts, sentence ids);
  - `cands` (ids, labels).
- `card` is not compared (it differs on purpose).
- If the bundle leaves something out on purpose, the test compares only what both have. For example, the bundle cuts `sections` positions to bundle units, so the test compares the section kind of each unit.

## Risks / Trade-offs

- [`app.sentences` → view `units` drops skipped units for `Stats`, `PolicySummary` and `PointsTab` in the app] → The numbers count only candidate units, and summary citations and point units are candidate units. The contract test and the e2e statistics tests check the numbers.
- [Component tests build the old props by hand] → They build one `analysis` value with a small test helper (`viewOf({...})` in `test/helpers/analysis-view.ts`) that fills defaults.
- [Getters hide where reactivity comes from] → `liveView` is a few lines, all forwarding. AGENT.md says that `app.analysis` is live and `bundleView` is fixed.

## Migration Plan

No data change. The implementation goes in task order with all tests green after each group. Rollback is a revert of the commit.
