# Tasks

## 1. Building blocks

- [x] 1.1 Add `unitAt(sentences, t)` to `src/lib/shared/explore.ts`. Verify: unit tests in `test/explore.test.ts` for a time before the first unit, inside a unit, between two units (the earlier one), after the last unit, and an empty list.
- [x] 1.2 Add `pause()` to `Player.svelte` (calls `pauseVideo()` when the player is ready). Add `pauseVideo()` to the YouTube stub in `e2e/support.ts` (sets `window.__yt.playing = false`). Verify: `npx svelte-kit sync && npx svelte-check` has 0 errors.
- [x] 1.3 Add an `onUserMove` callback to `ExploreCanvas.svelte` for drag, wheel and pinch. Verify: the existing explore e2e tests pass.

## 2. The video in the panel

- [x] 2.1 Add a fifth tab 「影片」 to `ExplorePanel.svelte`, shown only with a `video` snippet. The snippet stays mounted and is hidden in the other tabs and when the panel is folded. Verify: e2e shows the five tabs, the video only in 影片, and no 影片 tab without a video.
- [x] 2.2 In `ExplorePage.svelte`, render the `Player` for `app.source?.videoId` in that snippet, with the 跟隨 button (`aria-pressed`) and the fallback note (no video time). Pause the player when the panel folds. A run without a video has no video area. Verify: e2e for a run with a video, the sample (no video), and a failed player script.

## 3. Sync

- [x] 3.1 Add `play(id)` and call it on a double click of a unit on the canvas and in the panel's unit lists (`onPlay`); a single click keeps its current action. Do not call it from the ‹ › steps, a tab change, a cell or an idea. Verify: e2e checks `window.__yt.seeks`: none for a single click in 發言組成 or in a chain list, one for each double click, none for the next button; a single click on a chain unit selects the chain; no text is selected.
- [x] 3.2 Derive `playingId` from the player time with `unitAt`. Mark the unit in `ExploreArticle` (class `playing`) and on the mini-map. Verify: e2e sets `window.__yt.time` and checks the mark, also between two units.
- [x] 3.3 Add 跟隨: on at the start; the canvas moves to the playing unit when it is not in view; user pan, zoom, 全部顯示, a mini-map click and `goToUnit` turn it off; `play` and the button turn it on. Verify: e2e for follow, drag turns it off, the button turns it on again, a panel move turns it off and a double click on again.

## 4. Article layout

- [x] 4.0 Put each unit of the article on its own line (`display: block`, highlight only around the text). Verify: e2e checks that the units of one paragraph start at the left edge of the column, one under the other, and the existing line and click tests pass.

- [x] 4.1 Remove the move back when the user cancels a conclusion idea. Verify: e2e checks that after cancel the canvas stays at the last source unit.
- [x] 4.2 Centre the transcript column between the panel and the mini-map on a move from the panel and from 跟隨, with a zoom that fits the column into that space (`centerColumn` in `shared/explore.ts`, a margin of 72 px on both sides so the reply lines stay visible). Verify: a unit test for `centerColumn`; e2e checks the column edges and the unit height after a click in a chain list.

## 5. Checks and docs

- [x] 5.1 Run `npx vitest run`, `npx svelte-kit sync && npx svelte-check` and `npx playwright test`. All must pass. Tests use only scratch data and examples folders, never the real `data/`, `examples/` or `.env`.
- [x] 5.2 Open the explore page of a copy of a real run with a video in a scratch `DATA_DIR` (with `MOCK=1`, read-only). Check the 影片 tab, a double click, 跟隨 and the fold at 1400 × 900 and at a short window (1280 × 640). Take screenshots and save them in the scratchpad.
- [x] 5.3 Update README.md, README.en.md and AGENT.md for the video in the explore panel.

## Workflow follow-up

- `/opsx:archive`, then commit and push when the user asks.
