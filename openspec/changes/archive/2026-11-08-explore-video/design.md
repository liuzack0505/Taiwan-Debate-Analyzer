# Design

## Context

- The explore page (`ExplorePage.svelte`, `/runs/[id]/explore`) fills the window. The layout drops the site header and the workspace, so the workspace's own player is not on this page. The run's video id is `app.source?.videoId`. The built-in sample has no video.
- `Player.svelte` loads the YouTube IFrame API once, reports the time every 250 ms (`onTime`), has `seek(t)` (seek and play) and `ready()`, and falls back to a plain embed with `onUnavailable(why)` when the API does not load. It has no pause.
- `ExplorePanel.svelte` is the floating panel (400 px wide, `max-height: calc(100% - 32px)`): a header with the tabs and the fold button, then the body of the mode (`.ep-body`, which scrolls). `open` is bindable. The page moves the canvas with `goToUnit(id)` (from the panel lists and the ‹ › steps) and 
- `clickUnit(id)` on the canvas selects a chain in 回應鏈 and only focuses lit units in the other modes. The panel lists call `chainUnit(id)` (focus and move).
- The e2e YouTube stub has `getCurrentTime`, `seekTo`, `playVideo` and `destroy`, and keeps the time in `window.__yt.time`.

## Goals / Non-Goals

**Goals:**
- The video in a 影片 tab and sync with the units (a double click plays, the playing unit is marked, 跟隨), with no change to what a single click does.

**Non-Goals:**
- No video on the public site in this change.
- No drag, resize or pop-out of the video. It is part of the panel.
- No change to the player of the run steps.

## Decisions

### The video is a fifth tab
`Mode` gets `'video'` and `MODES` a fifth entry 「影片」; the panel shows it only when it gets a `video` snippet (the run has a video id). The snippet is rendered after the header in a wrapper that is hidden (`display: none`) unless the 影片 tab is chosen and the panel is open. It is never removed: removing it would load the YouTube iframe again and stop the video. So the video keeps playing in the other tabs, and a double click in any tab plays it. The 影片 tab has no mode body. Changing to it clears the selection of the earlier tab, as every tab change does.

When the panel folds, the page calls `player.pause()`. A new `pause()` in `Player.svelte` calls `pauseVideo()` when the API is ready.

*Alternatives:* the video at the top of the panel above the tabs (the first version: it made the panel tall), and a separate floating box.

### One seek path, by double click
`ExplorePage` has `play(id)`: it finds the unit and calls `player.seek(unit.start)`. `ExploreArticle` and the panel lists of the modes call it from `ondblclick` (an `onPlay` prop). The single click keeps its handler (`clickUnit`, `chainUnit`), so the first click of a double click does what a single click does. A `mousedown` with `detail > 1` is prevented on a unit, so a double click does not select a word. The ‹ › steps, a tab change, a cell and an idea do not call `play`.

*Alternative:* a second single click on the same unit. Rejected: it is easy to do by mistake while the user reads a chain.

### The playing unit
`unitAt(sentences, t)` in `src/lib/shared/explore.ts` is a pure binary search over the start times. It returns the last unit with `start <= t`, or null before the first unit. `onTime` sets `playTime`, and `playingId` is derived from it. Ticks at the same unit do not change it, so the article does not render again every 250 ms.

`ExploreArticle` gets `playingId` and adds a class `playing` to that unit: an underline in the accent colour and a small ▶ before it. It does not change the colour or the fade of the mode's highlight, so both can show on one unit. The mini-map gets one more mark for the playing unit.

### 跟隨
`follow` starts on. When `playingId` changes and `follow` is on, the page moves the canvas to the unit with a short animation, only when the unit is not fully in the visible space to the right of the panel.

These turn `follow` off: the canvas's user pan, wheel and pinch (an `onUserMove` callback of `ExploreCanvas`), the zoom buttons and 全部顯示, a click on the mini-map, and `goToUnit` from the panel. `play(id)` and the 跟隨 button turn it on. The button shows the state with `aria-pressed`. The follow move uses its own `animateTo`, not `goToUnit`, so it does not turn itself off.

### Player fallback
When `onUnavailable` fires, the panel shows the embed and a note 「影片無法跟著文字同步」, 跟隨 is hidden, and a double click on a unit does nothing to the video.

## Risks / Trade-offs

- [The video plays while it is hidden in another tab] → The playing unit is marked on the canvas, and the 影片 tab shows it again.
- [Follow fights with the user's own moves] → Every user move turns it off, and the button shows that it is off.
- [A double click is not found on a touch screen] → The local app is used on a desktop. A touch gesture can come later.
- [The YouTube iframe in a translucent panel] → The video area has a solid background.
