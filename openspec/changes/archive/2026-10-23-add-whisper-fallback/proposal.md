## Why

Some videos (e.g. replays of live streams such as `Uu0abOLw5bs`) have no captions at all, so every caption source fails and the user must find a transcript elsewhere. Transcribing the audio locally with Whisper lets the app produce a transcript for any public video, with no API key or paid service.

## What Changes

- Add a last-resort transcript source: when all caption sources fail, download the video's audio, transcribe it locally with Whisper on the machine's GPU, and return cues in the same shape as captions.
- Run automatically (no confirmation step); report progress to the client since long videos take minutes.
- Download the Whisper model file once on first use into a local cache; reuse it afterwards.
- Download the audio with a yt-dlp binary that the app fetches itself on first use into a local cache (YouTube rejects `youtubei.js` audio downloads without a PO token); yt-dlp is used for this step only, captions stay on `youtubei.js`.
- Decode the audio with a bundled ffmpeg binary from npm, so users still install nothing manually.
- Result reports `via: 'whisper'`, `auto: true`, so the UI can tell users the text is machine-transcribed.
- Assumption: building on `replace-yt-dlp-with-youtubei` (audio is fetched via `youtubei.js`); this change should be applied after it.

## Capabilities

### New Capabilities
- `audio-transcription`: Producing timestamped transcript cues from a video's audio when no captions exist.

### Modified Capabilities
<!-- none: the caption-fetching spec from replace-yt-dlp-with-youtubei is not yet archived, so the fallback hook is described in this new capability -->

## Impact

- Code: new `lib/whisper.js`; `lib/youtube.js` (add Whisper as final source); `server.js` (progress reporting) and client UI (progress/“machine-transcribed” notice).
- Dependencies: `whisper-cpp-node` (prebuilt Metal binary for macOS arm64, Vulkan for Windows x64), `ffmpeg-static`; a yt-dlp standalone binary downloaded at runtime from GitHub releases (not an npm dependency).
- Disk: a small yt-dlp binary (~30 MB) and one Whisper model download (~500 MB for `small`, ~1.6 GB for `large-v3-turbo`).
- Platform: GPU speed on Apple Silicon and Windows x64 only; other platforms are unsupported by `whisper-cpp-node` and get the existing caption error.
- Risk: long videos take minutes and use significant CPU/GPU; Chinese accuracy depends on model choice.
