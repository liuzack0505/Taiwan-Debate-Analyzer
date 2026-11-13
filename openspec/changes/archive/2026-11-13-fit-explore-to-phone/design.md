# Design

## Context

- This change is written against the specs as they will be after `link-replies-with-haiku`, `rerun-reply-passes`, `remove-old-run-code` and `review-chains-in-explore`. Those four changes are in the working tree and not archived. The deltas of this change copy the requirement text after those changes. In particular, `review-chains-in-explore` changed these requirements: "A floating card shows one QA chain at a time" (with the panel width `min(400px, 100% − 32px)`), "Selecting a chain shows its lines" and "Hovering a line shows the connection". Archive order: `link-replies-with-haiku`, `rerun-reply-passes`, `remove-old-run-code`, `review-chains-in-explore`, then this change.
- Before this change:
  - `ExplorePage` set the opening view with `k = min(1, (vp.w − leftCover − 48) / world.w)` and put the world in the middle of the space right of the panel. This space included the mini-map.
  - `columnAt` used `centerColumn`, with the space between the panel and the mini-map that it measured (`#ex-minimap`).
  - `selectChain` called `goToUnit(first unit)`.
  - The line card was put at `min(x + 18, innerWidth − 380)` and `min(y + 18, innerHeight − 260)`.
  - The panel was always a floating card at the top left. On a 390 px phone it covered almost all of the canvas, and the article was 720 px wide, so the column zoom was about 39 %.
- We checked the problems on the screenshots that were made before the change (`scratchpad/shots/explore-phone-light.png`, `ex-phone-chain1.png`, `explore-desk-light.png`, `ex-judged-edge1-dark.png`). All four problems were there. The column at 100 % ended at x = 1296, and the mini-map started at x = 1276.

## Goals / Non-Goals

**Goals:**
- The page can be used on a phone: the canvas is visible, the text is readable, and the top bar is on one line.
- A move never makes the text unreadable.
- A long chain is fitted into view on a desktop.
- The line card is always fully in the window.
- The opening column does not run under the mini-map.
- Keyboard focus is visible in light and dark mode.

**Non-Goals:**
- No change to the modes, the data, the API or the public site.
- 「全部顯示」 still fits the whole article, also on a phone, where the zoom is then less than 1 %. It is an overview. It is not for reading.
- No mini-map on a phone. The user drags the canvas. The sheet covers the corner where the mini-map was.
- No placement change for the unit hover card (`#unit-card`). It shows only on a mouse hover, and it already flips above the unit. On a phone it does not show at all (touch has no hover).
- The panel is not a sheet between 700 px and 1000 px. There it floats over the left of the canvas, as before.

## Decisions

### Pure view maths in `shared/explore.ts`
All the geometry is in pure functions that use a `Space` (`left`, `right`, `top`, `bottom` in canvas pixels): the part of the canvas that the open panel, the mini-map or the phone sheet does not cover. `ExplorePage.freeSpace()` measures it each time it is needed. It reads the width of the mini-map, and on a phone the top of the sheet. So the maths does not need to know about components.

- `centerColumn(col, y, space, limits, { pad, minK })` fits the column width between `space.left + pad` and `space.right − pad`, and does not go below `minK`. When the column is too wide at `minK`, it starts near the left edge of the space, so that there is room for the reply lines, and it can go past the right edge. We prefer readable text to a fully visible line.
- `firstView(col, space, { pad })` is the opening view: the same fit with a 24 px pad (16 px on a phone), not above 100 %, from the top.
- `chainView(chain, focus, col, space, limits, { pad, minK, vpad })`:
  1. If the chain fits at the column zoom, it uses the column zoom and puts the chain in the middle of the space.
  2. If not, the zoom is `max(minK, (height − 2·vpad) / chain.h)`. This is the 全部顯示 idea for the chain.
  3. If the chain still does not fit, it puts the focus unit (the first unit) in the middle and keeps the visible window inside the chain. So the view does not show empty text above the chain.
- `edgePath(x0, y1, y2, maxBend)` is the old reply curve with a limit for the bend: 178 on a desktop, as before, and 44 on a phone, where the margin left of the column is only 40 px.
- `placeCard(at, size, vp, { gap, margin, avoid })` tries four places: right-below, right-above, left-below and left-above the anchor. It pushes each place into the window and gives it a score: covered area × 1000 + the distance that it moved. The first place that has the smallest score wins. So the card never leaves the window. It covers the selected unit only when every place covers it.

### Readable zoom: 0.65
The article text is 19 px, so 0.65 gives about 12 px on the screen. This is the smallest size that is comfortable to read on a phone and on a desktop. One constant (`READABLE_K`) is used for a move to a unit, for 跟隨 and for a chain.

*Assumption:* the brief does not give a number. 0.65 was chosen because the phone column (400 px) fits at 0.775, and a long chain at 0.65 still shows about 10 lines above the sheet.

### Phone: below 700 px
`isPhone(vp.w)` (`PHONE_MAX` = 700) drives the logic, and `@media (max-width: 699px)` drives the styles. The explore page is fixed full screen, so the canvas width is the window width, and the two tests agree.

- **Sheet.** `ExplorePanel` keeps one bound `open` (the fold state). On a phone it shows a handle and places the panel at the bottom: full width, `height: min(52%, 460px)`, `padding-bottom: env(safe-area-inset-bottom)`. The height is fixed, not a max height. So the free space above the sheet does not change when the content of a mode changes, and a move can use the space at once. When the sheet is folded, it is as tall as its content: the handle, the tabs and the 「‹ title ›」 row that every mode keeps when folded.
- **Handle.** A tap toggles the sheet. A swipe of more than 24 px opens it (up) or folds it (down). The handle captures the pointer, so a swipe that ends outside the handle still counts. The handle is `aria-hidden`: the fold button `#panel-fold` stays the control for the keyboard and for screen readers, and its arrow points the other way on a phone (▾ folds a sheet down).
- **No mini-map; a narrow column.** The article is 400 px wide on a phone, so the opening zoom is about 90 % and a move zooms to about 78 %. The world padding is 48 px instead of 80 px.
- **Top bar.** All its parts are `flex: 0 0 auto` with `white-space: nowrap`, except the title, which shrinks and gets an ellipsis. The zoom buttons are now `.zb` buttons, not `.btn.small` buttons. On a phone they are 36 px round icons, and the back link shows only 「←」. Their text labels stay in the DOM, visually hidden, so the accessible names (「回到政見摘要」, 「全部顯示」) do not change.
- **Safe area.** Only the explore page adds `viewport-fit=cover` (a second viewport meta in `<svelte:head>`, which is removed when the user leaves the page). Without it, `env(safe-area-inset-*)` is always 0. The sheet pads its bottom, the top bar pads its top, and the page pads its left and right sides by the safe area. The other pages keep the default viewport.

### Opening view after the mini-map is drawn
The first measure runs while `vp` is still 1 × 1. At that size the page thinks that it is on a phone, and the mini-map is not drawn yet. The opening view is therefore computed one tick after `vp` gets its real size. A `starting` flag makes sure that this happens only once.

### Chain selection
`selectChain` (the ‹ › buttons and the chain list) now uses `chainView` with the box of all units of the chain (`boundsOf`). It stops 跟隨. A click on a unit in the article still does not move the canvas, and a click on a row of the tree still uses `goToUnit`.

### Line card placement
The card is drawn with `visibility: hidden`. An effect reads its size (`getBoundingClientRect`) and the screen box of the focused unit. Then it sets `cardAt` from `placeCard`. The pointer moves keep the anchor up to date. Keyboard focus on a line uses the middle of the box of the path as the anchor. On a phone, the card is `min(360px, 100vw − 16px)` wide and `100vh − 16px` high at most.

### Keyboard focus
- `ExploreArticle`: `.u:hover` keeps the tint. `.u:focus-visible` is `outline: 2px solid var(--focus); outline-offset: 3px`. It comes after `.u.playing`, so it wins over the dashed frame of the playing unit while it has focus.
- `app.css`: `.line:focus:not(:focus-visible) { outline: none }`, and `.line:focus-visible` (also `.line.focused:focus-visible`, which used to say `outline: none`) is the 2 px ring, inset by 2 px. `focusLine` after a mouse action still shows only the tint.
- `--focus` already exists for light and dark. The contrast test now also checks it on `--accent-tint`, the hover tint. A new style test fails when a `:focus` rule removes the outline other than for `:not(:focus-visible)`.
- **Focus in the canvas.** The viewport is `overflow: hidden`, but the browser still scrolls it to show a focused element. This moved the world and broke the view maths. `ExploreCanvas` sets the scroll back to 0. `ExplorePage.focusIn` moves a unit that has keyboard focus (`:focus-visible`) and is not in the free space to the middle of that space, at the same zoom. When the unit is out of view sideways, it uses `goToUnit`. A mouse click on a unit never moves the canvas.

## Risks / Trade-offs

- [At 0.65 a very long chain does not fit] → The view shows the first unit and as much of the chain as it can. The tree in the panel and the mini-map still show the whole chain.
- [Narrow desktop windows (1001–1220 px) with the panel open] → At 0.65 the column can go under the mini-map. Readable text is more important. The user can fold the panel.
- [The sheet covers about half of a phone screen] → The user folds it to a peek with one tap or swipe. Moves use only the space above it.
- [The scroll reset hides the browser scroll for one frame] → Not visible in practice. It also fixes the old drift of the world after keyboard focus on a line.
