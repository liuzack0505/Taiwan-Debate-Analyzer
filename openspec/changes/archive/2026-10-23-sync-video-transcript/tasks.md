# Tasks

## 1. Player with API

- [x] 1.1 Replace the raw iframe with a lazily loaded `YT.Player` in `renderPlayer()` (create on new source, destroy the old one, 8 s load timeout with fallback iframe and a notice), and switch `seek(t)` to the player API; verify in the browser that the video loads, and that timestamp buttons still seek
- [x] 1.2 Add a pure `findCueIndex(cues, t)` helper in `public/segment.js` and a node:test unit test covering before-first, exact start, in-gap, last cue, and empty list (`npm test` passes)

## 2. Video → transcript

- [x] 2.1 Add the 250 ms poll that maps `getCurrentTime()` to a cue index and toggles a `.current` class only on change, with CSS for the highlight; verify by playing the video and by dragging the progress bar while paused and while playing
- [x] 2.2 Re-apply `.current` after `renderSpeakers()` re-renders (e.g. changing a turn's speaker mid-playback) and verify the highlight survives
- [x] 2.3 Implement follow mode: scroll the transcript container only when the current line is out of view; user `wheel`/`touchmove`/`pointerdown` on the container stops following and shows a "跟隨播放" button; button or sentence click resumes. Verify each of the three spec scenarios manually

## 3. Transcript → video

- [x] 3.1 Make clicking a sentence's text or timestamp seek and play, set it current, and resume following; remove `S.openLine`, `reassignBar`, and the `data-assign` handler and the "點任一行…改講者" hint. Verify clicking text no longer opens the speaker bar and the turn dropdown still changes speakers
- [x] 3.2 Verify sources without video (paste, sample) show no highlight or follow button and nothing errors in the console

## 4. Docs

- [x] 4.1 Update `README.md` and `AGENT.md` (sync behavior, new click behavior, speaker correction via turn dropdown) and verify no remaining text describes click-a-line speaker reassignment (`grep -rn "從那行" README.md AGENT.md public/`)

## 5. Integration

- [x] 5.1 End-to-end in the browser with a captioned video and with a long Whisper-transcribed video (~1,600 cues): playback follows smoothly, no visible lag or console errors, and the follow/resume flow works
