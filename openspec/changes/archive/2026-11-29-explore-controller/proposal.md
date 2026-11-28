## Why

The explore page (`src/lib/components/explore/ExplorePage.svelte`, 722 lines, 75 runes) mixes two kinds of work. One is the selection rules: the mode, the selected point, idea or attack cell, the focused unit, the click timer, the play de-duplication and the follow switch. The other is geometry: the camera, measuring, cards and the mini-map. The rules can only be tested through the DOM.

The same small rules are also copied:

- the wrap-around step (`((i + by) % n + n) % n`) appears in 4 places (`ExplorePage` ×2, `AttackMode`, `ConclusionMode`);
- the clamp `Math.min(i, Math.max(0, n - 1))` appears in 4 places (`ExplorePage`, `Stats`, `ConclusionMode` ×2);
- the idea key `cand|direction|idea` is parsed in `ExplorePage` and again in `ConclusionMode`;
- `ConclusionMode` keeps its own candidate and direction state, outside the page's selection.

Stats and the explore panel act differently on purpose. When a cell empties, Stats picks the first cell that still has attacks, and explore goes back to the table. At the ends, Stats stops and explore wraps around. Nothing names these choices.

## What Changes

- **New `src/lib/shared/selection.ts` (pure):** `wrap`, `clampIndex`, `stepIndex(i, by, n, ends)`, `cycle(list, current, by)`, `parseIdeaKey` / `ideaOf(summary, key, has)`, `pointsOfUnit(chains)`, `currentPoint(chains, id)`, `pointForUnit(pointsOf, current, unit)` and `cellOrFirst(picked, count, first)`. The copies above use them, so the Stats and explore policies are named options (`ends: 'stop' | 'wrap'`).
- **New `src/lib/client/explore-controller.svelte.ts`:** a class `ExploreController`, like `StepJob`. It reads an `AnalysisView` (never `app`) and owns the mode, the selection, the point, the idea and attack cursors, the focus, the section kind, the graph section and its pending move, the conclusion panel's candidate and direction, the click timer (220 ms), the play de-duplication (600 ms), the follow switch and the player time. It moves the canvas and the player only through an `ExploreIO` (`move`, `seek`, `pause`, `unpick`, `dismiss`).
- **`ExplorePage`** creates the controller and keeps the camera, measuring, the hover cards and their timer, the mini-map, the edge layer and the step that waits for the graph's layout.
- **`ConclusionMode`** takes the candidate and the direction from the controller (`cand`, `dir`, `onCand`, `onDir`) instead of keeping them.
- **No user-visible change.**

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor (`skip_specs: true`).

## Impact

- **Code:**
  - new `src/lib/shared/selection.ts` and `src/lib/client/explore-controller.svelte.ts`;
  - changed `ExplorePage`, `ConclusionMode`, `AttackMode`, `Stats` and `AttackDetails`.
- **Tests:**
  - new `test/selection.test.ts`;
  - new `test/components/explore-controller.test.ts`: the transitions with a fake `ExploreIO` and fake timers;
  - `test/components/explore.test.ts` passes the conclusion state as props;
  - every e2e test stays.
- **Docs:** AGENT.md (the explore-page paragraph and the file map).
