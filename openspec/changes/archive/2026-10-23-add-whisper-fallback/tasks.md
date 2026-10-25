# Tasks

## 1. Dependencies and spike

- [x] 1.1 Install `whisper-cpp-node` and `ffmpeg-static`; verify both import in Node and `ffmpeg-static` binary reports its version
- [x] 1.2 Spike on a 2–3 minute Chinese clip: download audio via the cached yt-dlp, decode with ffmpeg, transcribe with `small` and `large-v3-turbo`; record speed and quality, and verify the default model choice in design.md is confirmed or updated

## 2. Core module

- [x] 2.1 Add `lib/whisper.js` model manager (cache dir, download with progress and size check, `WHISPER_MODEL` override) and verify with a unit test using a tiny model and a re-run that skips the download
- [x] 2.2 Add yt-dlp binary manager (cache dir, platform asset download, `YT_DLP_PATH`, self-update retry) and verify a first run downloads it and a second run reuses it
- [x] 2.3 Add audio fetch via yt-dlp + ffmpeg decode to temp WAV with cleanup in `finally`; verify the temp file is removed after success and after failure
- [x] 2.4 Add transcription with segment normalisation (time parsing, overlap clipping, repeat filter, language selection); verify with a unit test on canned segments and a real short clip returning Chinese cues

## 3. Integration

- [x] 3.1 Add Whisper as the final source in `fetchTranscript` returning `via: 'whisper'`, `auto: true`, and combined error messages (including unsupported platform); verify with `Uu0abOLw5bs`-style caption-less video and with a captioned video (whisper not invoked)
- [x] 3.2 Make `POST /api/transcript` stream progress events and handle client disconnect abort and single-job concurrency; verify with curl that events arrive and an abort stops ffmpeg/whisper
- [x] 3.3 Update the client UI to show progress and a "machine-transcribed" notice; verify manually in the browser

## 4. Docs and integration

- [x] 4.1 Document the feature, model download size, platform support and `WHISPER_MODEL` in `README.md` and `AGENT.md`; verify documented commands work as written
- [x] 4.2 End-to-end: run `npm start` and analyze a caption-less debate video; verify transcript loads and analysis runs
