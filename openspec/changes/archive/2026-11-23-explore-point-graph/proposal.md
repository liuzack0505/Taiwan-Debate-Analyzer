## Why

Step 4 shows a discussion point as a graph: one box for each unit with its full text, one line for each reply, and the replied-to words marked. The explore page shows the same point as a tree of 16-character previews in the panel and as curved lines beside the transcript. The curved lines are hard to follow, and the reader sees two different pictures of one thing.

## What Changes

- The 討論點 mode of the explore page shows the graph of step 4. The canvas has two sections: the transcript, and the graph of the selected point to the right of it, at the height of the first unit of the point.
- Only one section is in view at a time. Pan and zoom stop at the edges of the section in view, and the other section is hidden.
- The 討論點 tab moves the canvas to the graph. One point is always selected (the first one at the start).
- The panel shows the list of all points as step 4 does (number, title, number of units). While the pointer is on a line or a box, the panel shows 「回應的是」 with the replied-to words marked.
- Each box has an icon button that moves the canvas to that unit in the transcript. A click on a unit of a point in the transcript moves the canvas back to its box.
- **BREAKING**: the curved reply lines of a point in the transcript, the tree of units in the panel, the 「‹ ›」 row with 「3 / 12」 of the 討論點 mode and the 「這個單位的討論點」 set are removed.
- The mini-map shows the section in view.
- The public site gets the same mode (it uses the same page). The public statistics page does not get a 討論點 section. Step 4 does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `debate-explorer`: the 討論點 mode shows the graph of a point in a second section of the canvas; the panel, the mini-map, the fold and the click on a unit change with it.

## Impact

- `src/lib/components/explore/ExplorePage.svelte`, `ChainMode.svelte`, `ExploreCanvas.svelte`, `ExploreMinimap.svelte`.
- `src/lib/components/TrackGraph.svelte` (new optional properties for the canvas), `PointsTab.svelte` (the 「回應的是」 block moves to a shared component; no change for the user).
- `src/lib/shared/explore.ts`: `chainRows`, `chainTree`, `chainView` are removed; new pure helpers for the section limits and the first view of a graph.
- Tests: `test/components/explore*.test.ts`, `test/components/public-explore.test.ts`, `test/explore.test.ts`, `e2e/explore.spec.ts`, `e2e/public.spec.ts`.
- `AGENT.md` file map.
