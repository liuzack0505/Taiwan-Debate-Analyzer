## Context

`ExplorePage` draws the transcript on a pan-and-zoom canvas (`ExploreCanvas`, a world moved with a CSS transform). In the 討論點 mode it highlights the units of one point, draws curved lines at the left of the column and shows a tree in the panel (`ChainMode`). Step 4 draws the same `PointChain` with `TrackGraph` inside `PointsTab`. The explore page already gets `PointChain[]` (edges, spans, refs) from `ExploreSource`, on the local site and on the public site.

## Goals / Non-Goals

**Goals:**
- One picture of a point in step 4 and in the explore page: the same component draws both.
- The reader can go from a box to its place in the transcript and back.
- The reader never sees the two sections together.

**Non-Goals:**
- No change to step 4 for the user.
- No 討論點 section on the public statistics page.
- No change to the attack mode (its lines and its line card stay).
- No edit of a point or a link in the explore page.

## Decisions

1. **`TrackGraph` is used again, with optional properties.** `fixed` (the canvas: boxes always 340 px wide, no horizontal scroll of its own, no `scrollIntoView`), `onLayout(boxes, size)` (the measured boxes, so that the page can move the canvas and draw the mini-map), `onLocate(id)` (the icon button on each box), `playing` (the box of the playing unit). Alternative: a second graph component for the canvas. Rejected: two renderers of one picture drift apart.

2. **The graph is an absolutely positioned child of the world**, at the right of the article column (a fixed gap) and at the top of the first unit of the point. It does not change the size of the world, so the transcript section keeps its measurements. The page keeps `section: 'article' | 'graph'`.

3. **Hidden, and limited.** The section that is not in view gets `inert` and a class that sets opacity 0 and `visibility: hidden` after a short opacity transition (the fade). `ExploreCanvas` gets a `bounds` function result (`clampView`, pure, in `shared/explore.ts`): after each pan, wheel or pinch the view is put back so that the section does not leave the free space by more than a margin. The zoom limits come from the section in view (the smallest zoom is "the section fits"). Moves made by the page (`animateTo`) are not clamped: they already target the section.

4. **First view of a graph** (`graphView`, pure): zoom 100 %; when the graph is wider than the free space, zoom out to fit the width but not below the readable zoom (65 %). When the whole graph fits, it is centred; when it does not, the top of the graph is at the top of the free space and the first box is centred across. A move to one box (from the transcript, from 回頭提) centres that box at the same zoom rule.

5. **The move waits for the measurement.** `TrackGraph` reports its layout only after every box has a height. The page keeps a pending target and moves the canvas when the layout of the selected point arrives.

6. **A click on a transcript unit waits 220 ms before it moves to the graph**, so that a double click (play the video from the unit) still works on a unit of a point. The double click cancels the move.

7. **The selected point is page state of its own** (`pointId`), not part of the selection that Escape clears. In the 討論點 mode Escape and a click on empty canvas clear only the focused unit. The page keeps the point when the user leaves the mode and comes back.

8. **The panel list is the step 4 list.** The 「回應的是」 block of `PointsTab` moves to a shared component `RepliedUnits` (markup and ids unchanged) and both use it. The column in the panel has a fixed height, as in step 4, so that the swap does not change the height of the panel. The row at the top of the mode stays a `Switcher` with no buttons: 「討論點」 and the title of the selected point; it is what the folded panel and the folded phone sheet show.

9. **The mini-map gets the section in view as its world**: in the graph, the boxes in the speakers' colours, the playing box, no section bands.

10. **Follow works only in the transcript section.** In the graph the time button of a box plays from that unit and the playing box has a mark.

## Risks / Trade-offs

- A point with many layers is wider than the window even at 65 % → the reader pans; the mini-map shows where. 
- The 220 ms wait makes the click on a transcript unit a little slow → only in the 討論點 mode, only for units of a point.
- With the panel folded the reader changes the point only with a 回頭提 button → accepted by the owner.
- `PointsTab` is touched by the shared block → its component tests must stay green without changes.
