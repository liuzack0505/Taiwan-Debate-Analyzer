# Design

## Context

See proposal.md for the reason. Today `PointsTab.svelte` sets its own width (`--ptw: min(100vw - 48px, 1800px)`) and has a grid of the list (`.pt-list`, 200–260 px, sticky below the header, `max-height: calc(100vh - 84px)`) and the graph card (`.pt-detail`). `TrackGraph.svelte` owns the hover state (`hoverEdge`, `hoverNode` → `activeLinks`: the reply links `{ from, to, spans }` that are marked) and draws the strip (`.tg-ctx`, `held`, `away`, `goTo`, `release`, `flash`). The page frame is `main.wrap` (max-width 1200 px, padding 40 px; 16 px in a narrow window).

## Goals / Non-Goals

**Goals:**
- One width for the three tabs, without a change to other pages.
- The replied-to words in the list column, with no movement of the graph and no delay on leave.

**Non-Goals:**
- No change to the layout of the graph, to the box widths (340 / 300 / 270 / 240 px) or to the explore page.
- No new behavior for touch or for windows narrower than 760 px.

## Decisions

1. **The width is set on the page frame.** `.wrap` keeps `max-width: 1200px` and its padding goes from 40 to 16 px in each window width. `PointsTab` loses `--ptw`. The first version set a negative margin of 24 px on the result tabs only; the owner then asked for one frame on the whole site, and that rule was removed. Alternative: a frame of 1,248 px with the 40 px padding. Refused by the owner: less room in a laptop window.
2. **`TrackGraph` tells the tab what is replied to; the tab draws it.** `TrackGraph` gets a callback prop `onReplied(units: { id, spans }[])`, called from an effect with the replied-to units of `activeLinks` (grouped by `from`, in time order), and with an empty list when nothing is active. The hover handlers set the hover only for `pointerType === 'mouse'` (the focus handlers stay), so a touch does not change the column. Alternative: move the hover state up into `PointsTab`. Refused: the graph also uses it for the marks and the pale boxes.
3. **The list stays in the DOM.** The `<ol>` of the list gets `hidden` while the column shows replied-to units, so its scroll position is kept and the change takes one frame. The column container (`.pt-list`) has a fixed height (`calc(100vh - 84px)`, 760 px and wider) and its sticky position in the two states; it does not scroll while it shows the replied-to units (`overflow: hidden`). With few points the list card has empty space below the rows; the owner accepted this.
4. **Two pure helpers in `src/lib/shared/explore.ts`, with tests.**
   - `nearSpans(text, spans)`: the parts to show, as `{ text, on }[]` with `…` parts. A sentence ends at 。！？!?； or at a line break. Each marked range is widened to the sentence before its first sentence and the sentence after its last; ranges that touch are joined. No span → the full text, no mark.
   - `shareHeights(natural, total)`: the height of each unit. If the sum fits, each gets its natural height. If not: units that need less than the equal part keep their height, and the others divide the remaining height equally (repeated until stable).
5. **The cut at the end.** Each unit is measured at its natural height (a `ResizeObserver`, as the boxes of the graph do), then gets a line clamp of `floor(height / line height)` lines when its part is smaller. The browser draws the 「…」 of the clamp.
6. **A folded box does not jump.** `shown()` in `TrackGraph` always starts at 0; the `lead` 「…」 is removed. The marks in a folded box that are below the third line are not visible; the column shows them.
7. **Sizes.** `.pt` grid: `300px minmax(0, 1fr)`, gap 16 px; `.pt-detail` padding 16 px. The layout below 760 px does not change.

## Risks / Trade-offs

- [The column changes many times while the pointer moves across the graph] → The owner asked for an immediate change; there is no delay to tune. The graph does not move, so the pointer target is stable.
- [A long unit with no marked sentence shows its full text and is cut] → Accepted by the owner (Q17 = full text). The 「全文」 button of the box shows all of it.
- [With 1,168 px the graph area is about 820 px: wide graphs scroll sideways more frequently than at 1,800 px] → Accepted by the owner. The boxes already adapt down to 240 px.
- [The scroll-to-box button is lost] → Accepted by the owner.
