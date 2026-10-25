# Design

## Context

`fetchTranscript` in `lib/youtube.js` tries caption sources in order and throws a 502 when all fail (see `replace-yt-dlp-with-youtubei`). `server.js` exposes it at `POST /api/transcript` as a single request/response. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- GPU-accelerated local transcription on Apple Silicon with zero manual installs.
- Reuse the existing cue shape so the rest of the app is untouched.

**Non-Goals:**
- No speaker diarization, no word-level timestamps, no OpenAI API option.
- No transcript persistence/caching across requests (may be a later change).
- No Linux GPU support.

## Decisions

1. **`whisper-cpp-node`** for inference (Metal on macOS arm64, prebuilt per-platform package). Alternatives: `smart-whisper` (also Metal, but last published Oct 2024); `transformers.js` (CPU only in Node, too slow for multi-hour video); OpenAI API (rejected by user: wants local/free).
2. **Model: `ggml-large-v3-turbo` default**, configurable via env `WHISPER_MODEL` (e.g. `small` to save disk). Rationale: Chinese quality matters for debates and turbo is fast on Metal. Stored under `~/.cache/debate-analyzer/models/`, downloaded from the official whisper.cpp Hugging Face repo with progress and a size check. Final size/defaults to be confirmed during apply by a timing test on the M4.
3. **Audio acquisition via a self-managed yt-dlp binary**, then **`ffmpeg-static`** decodes to 16 kHz mono wav. Spike finding: `youtubei.js` IOS/ANDROID_VR audio URLs return 403 after ~1 MB (PO token required) and no HLS manifest exists for ended streams. The app downloads the standalone yt-dlp release (`yt-dlp_macos` / `yt-dlp.exe`) from GitHub into `~/.cache/debate-analyzer/bin/` on first need, runs `yt-dlp -U` when a download fails, and honours `YT_DLP_PATH`. yt-dlp is passed ffmpeg's path (`--ffmpeg-location`) and extracts audio itself. Alternatives: PO token via `bgutils-js` + `jsdom` (fragile, untested); `youtube-dl-exec` (postinstall script, same binary); requiring a user-installed yt-dlp (violates the no-install goal). Captions remain on `youtubei.js` (no yt-dlp).
4. **Chunking:** decode to a temp WAV file on disk, then transcribe via `fname_inp`, using the library's streaming `on_new_segment` callback for progress. Avoids holding hours of float32 PCM (~700 MB for 3 h) in memory. Temp file deleted in `finally`.
5. **Language:** `language: 'zh'` first with an initial prompt in Traditional Chinese to bias output script; fall back to auto-detect if the video title is not CJK. Detection heuristic is simple (CJK characters in title).
6. **Progress transport:** keep `POST /api/transcript` for caption results, but when whisper is needed, respond via streamed NDJSON/SSE events (`progress`, `result`, `error`) so the connection stays alive. Alternative: job id + polling — rejected as more moving parts for a single-user local app. Disable server/proxy request timeouts for this route.
7. **Concurrency:** one transcription at a time; a second request for another video waits or gets a "busy" error.
8. **Segment normalisation:** convert `HH:MM:SS,mmm` strings to seconds, drop empty text, clip overlaps, drop known Whisper hallucination lines on silence (e.g. repeated identical cues).

## Risks / Trade-offs

- [Hours-long run on a laptop] → show progress, allow cancel when the client disconnects (abort download/transcription).
- [YouTube blocks audio download or yt-dlp breaks] → self-update the binary once and retry; otherwise surface the error; user can still paste a transcript.
- [GitHub download of yt-dlp fails or is offline] → clear error naming the cause.
- [Whisper hallucinations/repetition] → VAD option and repeated-cue filter; flag text as machine-transcribed in the UI.
- [Large model download] → one-time, progress shown, configurable smaller model.
- [Unmaintained or breaking native package] → isolate behind `lib/whisper.js` so the engine can be swapped.

## Migration Plan

Additive; apply after `replace-yt-dlp-with-youtubei`. Rollback by removing the last source from the fallback list.

## Open Questions

- Exact default model (turbo vs small) after measuring speed and Chinese accuracy on a sample clip.
