# Tasks

## 1. Dependency

- [x] 1.1 Run `npm install youtubei.js` and verify it appears in `package.json` and `node -e "import('youtubei.js')"` succeeds

## 2. Implementation

- [x] 2.1 Add `viaYoutubei` in `lib/youtube.js` (lazy shared `Innertube`, track list from `getInfo`, json3 fetch, reuse `parseJson3`) and verify it returns cues for a manual-caption video
- [x] 2.2 Adapt `chooseLang` to `caption_tracks` and verify with a small script/unit test covering manual-first, auto-only (`asr`), and no-track cases
- [x] 2.3 Remove `viaYtDlp`, `run`, and unused imports; set fallback order to `youtubei.js` → `youtube-transcript`; update error labels. Verify with `PATH` lacking yt-dlp that a video with auto captions still returns a transcript with `via: 'youtubei.js'`
- [x] 2.4 Verify error paths: invalid URL → 400, caption-less video → 502 listing both sources

## 3. Docs

- [x] 3.1 Update `README.md` (remove yt-dlp install line and table row wording) and `AGENT.md` module table; verify `grep -ri "yt-dlp" README.md AGENT.md lib` returns nothing

## 4. Integration

- [x] 4.1 Run `npm start` and analyze a real video end-to-end without yt-dlp installed; verify transcript loads in the UI
