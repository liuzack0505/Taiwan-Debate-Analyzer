## Why

A double click on a unit plays the video from it, but nothing on the explore page says so. On some phones a double tap does not send a double click, so the feature does not work there.

## What Changes

- The hover card of a unit ends with the muted hint 「連點兩下從這句開始放影片」.
- The 影片 tab shows 「連點兩下句子開始播放影片」 next to the 跟隨 button.
- Neither hint shows when the run has no video or the player cannot load.
- On a touch screen, two taps on the same unit within 350 ms play the video from it (the canvas, the 攻擊 list and the 結論 list); the video starts once.
- A double click while another tab is open keeps playing the hidden video, as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `debate-explorer`: the hints and the double tap. The explore page is the same on the local app and the public site.

## Impact

- `src/lib/components/explore/ExplorePage.svelte`, `ExploreArticle.svelte`, `AttackMode.svelte`, `ConclusionMode.svelte`; new `src/lib/client/double-tap.ts`.
- Tests: `e2e/explore.spec.ts`.
