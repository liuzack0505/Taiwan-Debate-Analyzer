# Design

## Context

- `ExploreArticle.svelte` renders each unit as a `span[data-unit]` with a `title` (the browser tooltip). `ExplorePage.svelte` owns the canvas, its `view`, and the line card (`#edge-card`), a `position: fixed` card that follows the pointer.
- The model's answers are in `app.labels` (`function`, `functionConfidence`, `topic`, `topicConfidence`, from the one JEV classification call per unit). The user's category is in `app.overrides`, the user's topic in `app.edits.get(id)?.topic`. Only candidate units have labels.
- `ExploreCanvas` reports user pan, wheel and pinch through `onUserMove`, and has a `dragging` state.

## Goals / Non-Goals

**Goals:**
- A card with category and 主題 and their confidences, after a 1-second rest of the pointer.

**Non-Goals:**
- No target, defense type or speech act on the card, and no chain results.
- No card on keyboard focus or touch.
- No card on the public site.

## Decisions

### Card content from a pure helper
`unitCard(id, { labels, overrides, edits })` in `src/lib/shared/explore.ts` returns `null` for a unit without a label, or `{ fn: { value, model, conf, changed }, topic: { value, model, conf, changed } }`. `value` is the user's value when there is one, else the model's. `conf` is the model's confidence. The page turns it into names with `app.L` and confidences into whole percentages (`Math.round(conf * 100)`). This keeps the rules testable without the DOM.

### Timer and events
`ExploreArticle` gets `onHover(id, el)` and `onLeave(id)`, called from `pointerenter` and `pointerleave` of a unit (pointer type `mouse` or `pen` only, so a touch does not open it). The page starts a 1000 ms timer on enter, and clears it on leave. When the timer fires and the unit still has a label, the page opens the card.

The card closes, and the timer is cleared:
- on `pointerleave` of the unit;
- on `onUserMove` of the canvas (drag, wheel, pinch);
- on any `animateTo` of the page (a move from the panel or 跟隨);
- on a tab change.

A `pointerenter` while the canvas is dragging does not start the timer.

*Alternative:* a CSS `:hover` delay. Rejected: the card needs data and a position in screen space outside the scaled world.

### Position
The card is `position: fixed`, like the line card, so it does not scale with the zoom. When it opens, the page reads the unit's first line box (`getClientRects()[0]`) and puts the card below its left end, 8 px away. When there is not enough space below, it goes above. It is kept inside the window, and not under the panel (its left edge is at least the panel's right edge when the panel is open). The card has `pointer-events: none`, so it never takes the pointer from the unit.

### No browser tooltip
The `title` of the unit is removed. The category is already shown by the underline colour, and the time by the paragraph head and the card.

## Risks / Trade-offs

- [The card covers the next lines] → It closes as soon as the pointer moves to another unit; the next card needs another 1 second.
- [A unit spanning several lines] → The card is placed by its first line box, near where the unit starts.
- [Old analyses without a topic confidence] → Not handled: there is no compatibility code for old runs.
