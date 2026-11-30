## Why

`src/lib/shared/explore.ts` held four groups that do not belong together, under the name of one page:

- the view maths of the canvas (camera);
- the graph of a discussion point, which `TrackGraph` draws in step 4, not on the explore page;
- text helpers (`preview`, `markSpans`), which the server imports;
- the hover card fields (`unitCard`), which only `client/analysis-view.ts` uses.

The file name gave no help to find these. A server file imported a module of the explore page.

## What Changes

- **New `shared/camera.ts`:** the view maths and the screen space (`fitView`, `zoomAt`, `centerOn`, `between`, `Space`, `centerColumn`, `firstView`, `graphView`, `clampView`, `boundsOf`, `isPhone`).
- **New `shared/track-graph.ts`:** `stackGraph`, `layoutGraph`, `graphPath`.
- **New `shared/text.ts`:** `preview`, `markSpans`.
- **`unitCard` and `CardField` move into `client/analysis-view.ts`.**
- **`shared/explore.ts` keeps** what only the explore page uses: `paragraphs`, `unitAt`, `edgePath`, `placeCard`.
- The tests are split in the same way. No function changes.

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

`shared/explore.ts`, `shared/camera.ts`, `shared/track-graph.ts`, `shared/text.ts` (new), `client/analysis-view.ts`, the components that import them, `server/discussion-points.ts`, the tests, `AGENT.md`. No user-visible change.
