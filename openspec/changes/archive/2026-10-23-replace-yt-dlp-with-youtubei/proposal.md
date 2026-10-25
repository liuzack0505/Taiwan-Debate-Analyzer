## Why

Caption fetching currently depends on the external `yt-dlp` binary, which every user must install separately (`pip`/`brew`/`winget`). Bundling `youtubei.js` as an npm dependency removes that setup step, so `npm install` is the only prerequisite.

## What Changes

- Add `youtubei.js` as an npm dependency and use it as the primary caption source (manual tracks first, then original-language auto captions, same selection preference as today).
- **BREAKING (internal)**: Remove the `yt-dlp` code path from `lib/youtube.js`; the app no longer invokes or detects `yt-dlp`.
- Keep `youtube-transcript` as a fallback when `youtubei.js` fails.
- Update README and AGENT.md to drop the yt-dlp install recommendation.
- Assumption: "replace yt-dlp" means yt-dlp is removed entirely (not kept as an optional extra), and `youtubei.js` also covers the auto-caption case yt-dlp handles today.

## Capabilities

### New Capabilities
- `youtube-transcript-fetching`: Resolving a YouTube URL/ID into timestamped caption cues with no external binaries required.

### Modified Capabilities
<!-- none: no existing specs -->

## Impact

- Code: `lib/youtube.js` (remove `viaYtDlp`, `run`, `chooseLang` inputs reshaped; add `viaYoutubei`), `package.json`/lockfile.
- Docs: `README.md`, `AGENT.md`.
- Callers of `fetchTranscript` (`server.js`) keep the same return shape; `via` value changes from `yt-dlp` to `youtubei.js`.
- Risk: `youtubei.js` relies on YouTube's private InnerTube API and may break when YouTube changes it.
