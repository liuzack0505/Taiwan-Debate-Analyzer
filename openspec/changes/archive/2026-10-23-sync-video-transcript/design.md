# Design

## Context

`renderPlayer()` in `public/app.js` injects a bare `<iframe …?enablejsapi=1>` and `seek(t)` sends `seekTo`/`playVideo` via `postMessage`. Playback time is never read. The transcript is rendered by `renderSpeakers()` as `.turn` sections of `.line` rows (`data-i` = cue index, `.ts` timestamp button, `.txt` text) inside a scrollable `#transcript` (max-height 560px); the player sits in a sticky column. Clicking `.txt` toggles `S.openLine`, which renders a `reassignBar`. `renderSpeakers()` rebuilds the whole transcript DOM on every edit. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Reliable video → transcript sync including progress-bar seeks while paused.
- Cheap per-tick work (no DOM rebuild).

**Non-Goals:**
- No LLM speaker splitting (separate change); no change to the results table's seek buttons beyond using the same `seek()`.
- No server changes, no word-level highlighting.

## Decisions

1. **Use the YouTube IFrame Player API** (`new YT.Player(el, { videoId, events })`), loaded once on demand from `https://www.youtube.com/iframe_api`. Alternatives: listen to raw `infoDelivery` postMessages (undocumented, no events while paused); parse the iframe via the embed URL only (cannot read time). `seek(t)` becomes `player.seekTo(t, true); player.playVideo()`.
2. **Poll `player.getCurrentTime()` every 250 ms** with `setInterval` for as long as a player exists, including while paused. This catches progress-bar drags without needing an event (the API has no seek event). 250 ms is below perceptible lag for sentences lasting seconds and negligible CPU.
3. **Active cue lookup by binary search** on `S.cues[i].start` (largest start ≤ t; none if t < first start). O(log n) per tick for multi-thousand-cue transcripts. Only touch the DOM when the index changes: toggle a `.current` class on the one `.line` (kept via a cached `Map` index → element rebuilt after each `renderSpeakers()`).
4. **Auto-scroll with manual override:** a `following` flag. Scroll the `#transcript` container (not the page) with `scrollTo` so the current line is vertically centered, only if it is outside the visible area. Mark programmatic scrolls (timestamp + flag) so the container's `scroll` listener can tell user scrolls (wheel/touch/drag via `wheel`, `touchmove`, `pointerdown` on the scroll container) from ours; a user gesture sets `following = false` and shows a "跟隨播放" button. Clicking a sentence or that button sets it back to true.
5. **Click handling:** in the `#transcript` click handler, `.txt` and `.ts` both call `seek(cue.start)` and set `following = true`. Remove `S.openLine`, `reassignBar` and the `data-assign` branch; `setSpeakerFrom` in `segment.js` is left in place (unused) for the later LLM change to reuse or delete. The turn dropdown keeps working.
6. **Re-render safety:** `renderSpeakers()` preserves scrollTop today; after it runs, re-apply the `.current` class from the last known index. Player is created once per loaded source (`renderPlayer`) and destroyed (clear interval, `player.destroy()`) when a new source loads.
7. **Failure handling:** if the API script errors or times out (~8 s), show a short notice in `#source-meta`, fall back to the plain iframe so the video still plays, and leave sync inactive.
8. **Layout:** the current line uses a left accent and background (`--soft`) from existing CSS variables; the follow button sits in the transcript toolbar, hidden unless `following` is false and a video exists. On narrow screens the player is not sticky (existing CSS), so sync still works but the video may scroll out of view; accepted.

## Risks / Trade-offs

- [IFrame API blocked or offline] → fallback iframe plus notice (Decision 7).
- [Distinguishing user scroll from programmatic scroll is brittle] → rely on input events (`wheel`, `touchmove`, `pointerdown`) rather than the `scroll` event alone.
- [Whisper/caption cues overlap or have gaps] → "most recent start ≤ t" rule handles both; no end-time logic needed.
- [Removing click-to-reassign removes a working feature before its replacement exists] → turn dropdown remains for corrections; the LLM split is planned next. Documented in README.

## Migration Plan

Frontend-only; ship together. Rollback is reverting `public/*`.
