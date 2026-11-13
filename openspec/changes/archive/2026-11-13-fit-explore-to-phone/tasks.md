# Tasks

## 1. Check the problems

- [x] 1.1 Look at the screenshots that were made before the change at 390 × 844 and 1440 × 900, and read the code of `ExplorePage`, `ExplorePanel`, `ExploreArticle` and `app.css`. Verify: each of the four problems shows (the panel covers the phone canvas, 「全部顯示」 wraps, a chain zooms to 9 %; the line card at `innerHeight − 260`; the column ends at x = 1296 and the mini-map starts at x = 1276; `.u:focus-visible` and `.line:focus` remove the outline).

## 2. View maths

- [x] 2.1 Add these items to `src/lib/shared/explore.ts`:
  - `PHONE_MAX`, `isPhone`, `READABLE_K` (0.65) and `Space`;
  - `centerColumn` with a `Space` and `minK`, with a column that starts at the left when it does not fit;
  - `firstView`, `boundsOf`, `chainView`, `edgePath` and `placeCard`.

  Verify: the unit tests in `test/explore.test.ts` cover these cases, and they pass:
  - the column with and without a minimum zoom;
  - the opening view at 1440, 1280 and 390;
  - a short, a long and a very long chain, and a chain on a phone;
  - the line bend and its limit;
  - the card flips, stays in the window and avoids the selected unit.

## 3. Phone layout

- [x] 3.1 In `ExplorePanel.svelte`, add the bottom sheet below 700 px: full width, fixed height, safe-area padding, the handle (tap and swipe, pointer capture, `aria-hidden`) and the fold arrow that points the other way on a phone. Verify: a component test taps and swipes the handle and checks `aria-expanded`, and the phone e2e test opens and folds the sheet.
- [x] 3.2 In `ExplorePage.svelte`, add `freeSpace()` and use it for the opening view, moves, 跟隨, 全部顯示 and the in-view check. Do not show the mini-map on a phone, and bend the lines less on a phone. In `ExploreArticle`, make the article column 400 px wide below 700 px. Verify: the phone e2e test finds no mini-map, the column is inside the screen, and the zoom is at least 65 %.
- [x] 3.3 Change the top bar so that it stays on one line. Use `.zb` buttons, which are icons on a phone, with visually hidden labels and an ellipsis on the title. Add the safe area of this page only (`viewport-fit=cover` in `<svelte:head>`). Verify: the phone e2e test checks that the bar is less than 64 px high, the title is one line, each button is not more than 40 px high and inside the screen, and the accessible names are 「全部顯示」 and 「回到政見摘要」.

## 4. Moves, chains and the line card

- [x] 4.1 `columnAt` uses the readable minimum, and `selectChain` uses `chainView` with the box of the chain. The opening view uses `firstView` one tick after the first measure. Verify: the 1440 × 900 e2e test opens at 100 % with the column right of the panel and left of the mini-map. A chain in a window 520 px high is fully in view, or it is at 65 % with its first unit in view. The phone e2e test selects the longest chain and gets at least 65 %, with the first unit above the sheet.
- [x] 4.2 Measure the line card after it is drawn, and place it with `placeCard`, avoiding the focused unit. Keep it hidden until it is placed, and limit its width and height to the window. Verify: the e2e test moves a line near the bottom of the window, hovers it, and finds the whole card in the window, above the pointer.

## 5. Keyboard focus

- [x] 5.1 Give `.u:focus-visible` in `ExploreArticle` and `.line:focus-visible` in `app.css` a 2 px `--focus` outline. Remove the outline only for `:focus:not(:focus-visible)`. Verify:
  - The style test fails on the old rules and passes on the new ones.
  - The contrast test checks `--focus` on `--accent-tint`.
  - The 1440 × 900 e2e test gets `solid 2px` after Tab and `none` after a mouse click.
- [x] 5.2 Set the browser scroll of the canvas back to 0 (`ExploreCanvas`). In `ExplorePage.focusIn`, move a unit with keyboard focus into the free space at the same zoom. Verify: the phone e2e test presses Tab to a unit under the sheet, and the unit moves above the sheet with a solid ring.

## 6. Check and document

- [x] 6.1 Make screenshots of every mode at 390 × 844 and 1440 × 900, in light and in dark (`scratchpad/shots-phone/`, built app in mock mode on a scratch data folder, with every non-GET API call blocked). Look at them and fix what is wrong. Verify: the screenshots show the sheet, one line in the top bar, chains at 65 % or more, the column clear of the mini-map, the line card in the window, and the focus ring in both colour schemes.
- [x] 6.2 Update AGENT.md (the rows for `shared/explore.ts`, the explore components and `app.css`), README.md and README.en.md. Verify: the rows name the new functions, the sheet and the focus rule.
- [x] 6.3 Run `npm run check`, `npm test`, `npm run test:e2e` and `openspec validate fit-explore-to-phone --strict`. Verify: 0 errors and 0 warnings, 520 unit tests pass, 63 e2e tests pass, and the change is valid.
