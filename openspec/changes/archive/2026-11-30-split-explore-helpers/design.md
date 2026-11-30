## Context

Candidate H of the second architecture review. The deletion test showed that `explore.ts` is not one module: deleting it moves each group to its callers and duplicates nothing. The split only helps people find the code; it adds no depth.

## Goals / Non-Goals

**Goals:** each module has one subject and a name that tells it; no server import from an explore module.

**Non-Goals:** taking the camera state out of `ExplorePage.svelte` (option H2, not done); changes to any function.

## Decisions

1. **The screen space goes with the camera.** `centerColumn`, `firstView`, `graphView` and `clampView` compute views, so they are in `camera.ts`, not in `explore.ts`.
2. **`markSpans` is a text helper,** not part of the graph: `RepliedUnits` uses it too.
3. **`unitCard` goes to `analysis-view.ts`,** next to the `UnitCard` type and its only caller (`liveView`). The public site has its own card.
4. **`edgePath`, `placeCard` and `unitAt` stay in `explore.ts`:** only the explore page and its controller use them.

## Risks / Trade-offs

Only import paths change. The type check, the tests and the bundle snapshot find a wrong path.
