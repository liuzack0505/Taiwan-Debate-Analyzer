## Why

The page embeds the YouTube video next to the transcript, but they only sync one way: a small timestamp button seeks the video. Playing the video or dragging its progress bar does not move the transcript, so users cannot read and watch at the same time to check where each sentence came from.

## What Changes

- Highlight the transcript sentence that matches the video's current time, updating while playing, after the user drags the YouTube progress bar, and while paused.
- Auto-scroll the transcript to keep the current sentence visible; stop following when the user scrolls the transcript manually, and resume when they click a sentence or a "follow playback" control.
- Clicking a transcript sentence (text or timestamp) seeks the video to that sentence.
- **BREAKING (UI)**: clicking sentence text no longer opens the per-line "change speaker from this line" bar; it only seeks. Speaker correction remains via each turn's dropdown. LLM-assisted speaker splitting is a separate, future change.
- Switch the embed from raw `postMessage` commands to the YouTube IFrame Player API so the app can read playback time and state.
- Sync applies only to YouTube sources; pasted transcripts and the sample have no video and behave as today (no highlight, no seek).

## Capabilities

### New Capabilities
- `video-transcript-sync`: Two-way synchronization between the embedded video's playback position and the transcript view.

### Modified Capabilities
<!-- none: existing specs cover transcript fetching only -->

## Impact

- Code: `public/app.js` (player setup, polling, active-line tracking, click handlers, removal of line-click reassign), `public/style.css` (current-line highlight, follow control), `public/index.html` (hint text, follow button).
- Dependency: YouTube IFrame API script (`https://www.youtube.com/iframe_api`) loaded at runtime; requires network access to YouTube, already required by the embed.
- Docs: `README.md` and `AGENT.md` UI notes (speaker editing gesture).
- No server or API changes.
