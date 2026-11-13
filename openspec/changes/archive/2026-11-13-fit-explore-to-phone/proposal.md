# Proposal

## Why

A UI review of the explore page found four problems. We checked each of them on screenshots before the change.

1. **Phone width (390 × 844) is broken.** The floating panel covers most of the canvas. In the top bar, 「全部顯示」 wraps into four lines, and the title is not visible. When the user selects a chain, the canvas zooms out to about 9 %, and the text cannot be read.
2. **The line card leaves the window.** The page puts the card at the pointer and pulls it back by a fixed estimate (`innerHeight − 260`). The card can be taller than that, so its bottom is cut off. A selected chain that is longer than the window is not fitted into view: only its first unit moves into view.
3. **At 100 % on a desktop (1440 × 900), the text column runs under the mini-map.** The ends of the lines are hidden after x ≈ 1275. The opening view keeps space for the panel but not for the mini-map. A move to a unit (`columnAt`) already keeps space for both.
4. **Keyboard focus is hard to see on the reading surfaces.** In the explore article, `.u:focus-visible` removes the outline and shows only a light tint. In the transcript, `.line:focus { outline: none }` removes the ring. In dark mode, the tint is almost the same colour as the background.

## What Changes

- **Phone layout (window narrower than 700 px):**
  - The panel is a bottom sheet: full width, a fixed height (`min(52 %, 460 px)`), and padding for the safe area of the phone. A handle at the top and the fold button open and close it. A swipe up or down on the handle also opens or closes it. When it is closed, only the handle, the tabs and the 「‹ title ›」 row show.
  - There is no mini-map. The article column is narrower (400 px), so the text stays readable.
  - The reply lines bend less, so that they stay on the screen.
- **Top bar:** it stays on one line. The title is cut with 「…」. On a phone, the back link and 「全部顯示」 are icon buttons, and their names stay available to screen readers.
- **Readable zoom:** a move to a unit or a chain never zooms below 65 % (`READABLE_K`). When the user selects a chain in the panel:
  - If the chain fits in view, the whole chain is put in view.
  - If it does not fit, the canvas zooms out until it fits, but not below 65 %.
  - If it still does not fit, the canvas stays at 65 % around the first unit and shows as much of the chain as it can.

  On a phone, the free space is the part of the canvas above the sheet.
- **Opening view:** the column is put between the panel and the mini-map, not under the mini-map. It is not zoomed above 100 %.
- **Line card:** the page measures the card after it is drawn. It puts the card right-below the pointer. When the card does not fit there, it tries right-above, left-below and left-above. It keeps the card fully in the window, and it does not cover the selected unit when another place is possible. On a phone, the card is never wider than the window.
- **Keyboard focus:** a 2 px ring in the focus colour (`--focus`, light and dark) shows on the units of the explore article and on the lines of the transcript. A mouse click shows no ring. When keyboard focus moves to a unit that is out of view or under the panel, the canvas moves the unit into the free space at the same zoom. The browser scroll that the focus causes is set back, so the coordinates of the canvas stay correct.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `debate-explorer`: the bottom sheet on a phone, the top bar on one line, the readable zoom for moves and chains, the chain fit, the opening view, the placement of the line card, the mini-map only on wide screens, and keyboard focus on units.
- `app-shell`: the focus ring is a 2 px line in the focus colour, for keyboard focus only, also on the clickable text of the transcript and the explore page.

The deltas are written against the specs as they will be after the changes `link-replies-with-haiku`, `rerun-reply-passes`, `remove-old-run-code` and `review-chains-in-explore`. Those changes are in the working tree and not archived. Archive them first, in that order, and then this change.

## Impact

- Code:
  - `src/lib/shared/explore.ts`: `PHONE_MAX`, `isPhone`, `READABLE_K`, `Space`, `centerColumn` (now with a `Space` and `minK`), `firstView`, `boundsOf`, `chainView`, `edgePath`, `placeCard`.
  - `ExplorePage.svelte`: `freeSpace`, the opening view, the chain fit, the edge layout, the card placement, the top bar, `focusIn`, no mini-map on a phone, and `viewport-fit=cover` for this page only.
  - `ExplorePanel.svelte`: the sheet, the handle and the fold icon.
  - `ExploreCanvas.svelte`: the scroll reset.
  - `ExploreArticle.svelte`: the focus ring and the narrow column.
  - `src/lib/styles/app.css`: the focus ring of `.line`.
- API and data: no change.
- External: none. No model request.
- Tests:
  - Unit tests for the new view maths.
  - A component test for the handle.
  - Style tests for the focus ring.
  - Two e2e tests: one at phone width and one at 1440 × 900.
- Docs: AGENT.md, README.md, README.en.md.
