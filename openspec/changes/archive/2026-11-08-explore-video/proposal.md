# Proposal

## Why

The explore page shows the whole transcript and the analysis, but not the video. To check what a candidate said, the user must leave the page and find the time in the video. The video belongs next to the text it comes from.

## What Changes

- The floating panel of the explore page gets a fifth tab 「影片」 with the YouTube video of the run and a 跟隨 button. The panel still opens on 發言組成. In the other tabs the video is hidden and keeps playing.
- A double click on a unit plays the video from the start of that unit. This is true for a unit on the canvas in every mode, and for a unit in a list of the panel (the units of a chain, the attack and its replies, the source units of an idea). A single click does what it does now (in 回應鏈 it selects the chain).
- While the video plays, the unit at the current time is marked on the canvas and on the mini-map. When 跟隨 is on, the canvas keeps that unit in view. Pan, zoom or a move of the canvas from the panel turns 跟隨 off; the 跟隨 button or a double click turns it on again. There is no video time outside the player.
- Folding the panel pauses the video. Unfolding keeps it at the same time.
- A run without a video has no 影片 tab, and the page works as now. When the YouTube player cannot load, the page shows the plain embed and says that the video does not follow the text.
- In the article on the canvas, each unit starts on its own line, instead of following the earlier unit on the same line.
- Cancelling a conclusion idea no longer moves the canvas back to where the idea was clicked. The canvas stays where it is.
- A move of the canvas to a unit from the panel (and from 跟隨) zooms so that the transcript column fits the space between the panel and the mini-map, and centres it there, with the unit at mid-height.
- The public site does not change. A later change can bring the same panel to it.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `debate-explorer`: each unit of the article is on its own line; the panel has a 影片 tab; a double click on a unit plays the video; the playing unit is marked and can be followed; folding the panel pauses the video.

## Impact

- `src/lib/components/explore/ExplorePanel.svelte`: the 影片 tab, whose content stays mounted (hidden) in the other tabs and when folded.
- `src/lib/components/explore/ExplorePage.svelte`: the `Player`, seek on a double click, the current unit from the player time, the 跟隨 state, the mark on the article and the mini-map.
- `src/lib/components/explore/ExploreArticle.svelte`: a mark for the playing unit and a double click on every unit in every mode.
- `src/lib/components/explore/ExploreCanvas.svelte`: a callback for the user's own pan and zoom.
- `src/lib/components/Player.svelte`: a `pause()` method.
- `src/lib/shared/explore.ts`: a pure helper for the unit at a time.
- Tests: unit tests for the helper, e2e tests in `e2e/explore.spec.ts`, and `pauseVideo` in the YouTube stub of `e2e/support.ts`.
- README, README.en and AGENT describe the video in the explore page.
- No new dependency, no API change, no change to saved files.
