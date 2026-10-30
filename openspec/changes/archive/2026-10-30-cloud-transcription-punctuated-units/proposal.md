## Why

Units are cut from Jev's per-cue sentence-end probability with fixed length rules, and the transcript they are cut from (local Breeze) has no punctuation. Measured on the saved 96-minute debate against a human transcript (`experiment.md`): the current units have a median of 50 characters, mix two sentences, and 17% of their cuts fall where a human transcript has no punctuation at all. Jev's probability is only about F1 0.70, and no free LLM, local punctuation model or other local speech model did better.

What did work: **cloud transcription with `microsoft/mai-transcribe-2`**. It writes punctuation and per-character timestamps in one call, costs about $0.10 per hour of audio (about $0.17 for this debate), and cut at its strong marks it reproduces your example split (「…完全一黨專制。」「獨裁和阿爸的經營底下，不僅弊病叢生，也是弊案不斷。」「現在綠色執政可以說是貪腐無能的暴政。」「賴清德先生，你有講過，2024是一場民主跟專制的選擇。」), with Jev confidence 0.796 against 0.824 for the current long units. A human transcript, when the user has one, is better still, and the app already accepts pasted transcripts.

## What Changes

- **One source tab replaces "YouTube 網址" and "貼上逐字稿"** (範例資料 stays): the **YouTube URL is required**, a **reference transcript is optional** (SRT/VTT, `[mm:ss]` lines or plain text, with or without punctuation).
- **Cloud transcription is the only speech-to-text.** Audio is downloaded (yt-dlp, ffmpeg), cut into chunks of about 2 minutes at quiet points, and sent to MAI-Transcribe-2 through OpenRouter; the Simplified-Chinese result is converted to Traditional (`opencc-js`). **Local Breeze/Whisper is removed** (`lib/whisper.js`, `whisper-cpp-node`, model download, GPU options, the benchmark script and their tests).
- **Candidates are found and confirmed before transcription, and they are the keyword hints.** After the URL is entered, the title and description are read and the candidates and moderator are found (one model call); the user edits the list (add, rename, renumber, remove) and presses a start button. The confirmed names (at most 30) go with every transcription request as a keyword list, and the same list is reused by the speaker step, which therefore makes no second model call (it reads the transcript opening only when the list is empty). MAI-Transcribe-2 accepts only a keyword list, not free text or captions; a test fixed 「阿爸」 → 「惡霸」 with an exact list, while irrelevant phrases made it worse.
- **Text, time and punctuation come from the best source of each:** reference text if given, else the cloud text; reference timestamps if given, else the cloud's per-character times (by aligning the two texts); the reference's punctuation if it has some, else the cloud's. The audio and cloud step is skipped only when the reference has both timestamps and punctuation.
- **Cues are cut at every punctuation mark**; a cue's text keeps its mark. Speaker turn points and video seeking keep working on cue indexes.
- **Units version 3 (H):** a unit ends at a strong mark (。？！) or a speaker change, with **no length cap and no cutting at commas**; **units shorter than 10 characters are merged** into the neighbouring unit of the same speaker. Units versions 1 and 2 stay readable for runs saved before, so old analyses and their labels do not move.
- **The Jev sentence-end phase is removed:** a new analysis no longer asks Jev where sentences end or which marks follow; the analysis is classification and linking only.
- **Caption fetching is removed** (`youtubei.js` captions, `youtube-transcript`): captions have no punctuation and more errors, and the cloud transcript replaces them. `youtubei.js` stays for the video title and description. *(Assumption: tell me if you want captions kept as a free source.)*
- Out of scope: captions or a transcript as hints (the model only takes keywords), hints other than names, other cloud models, keeping a local transcription path, a UI to move unit boundaries by hand, correcting recognition errors other than through a reference transcript.

## Capabilities

### New Capabilities
- `transcript-source`: the single source input (YouTube URL required, optional reference transcript), what is detected in the reference (timestamps, punctuation), when audio and cloud transcription are used, how the sources are merged, and how cues are cut.

### Modified Capabilities
- `audio-transcription`: cloud transcription of the video's audio (chunked, punctuated, per-character times, Traditional characters) replaces local Whisper; the local model, GPU and model-download requirements are removed.
- `sentence-units`: units are cut at strong punctuation and short units are merged; the Jev sentence-end and fixed-length rules are removed.
- `analysis-runs`: runs come from a YouTube URL (with an optional reference) or the sample; a saved analysis records units version 3 without sentence-end probabilities and older versions keep working.
- `speaker-identification`: the candidates come from the list the user confirmed before transcription; the speaker step reuses it and reads the transcript opening only when the list is empty.
- `youtube-transcript-fetching`: retired (caption fetching is removed).

## Impact

- Code: new `lib/cloud-asr.js` (chunking, OpenRouter client, retries), `lib/align.js` (text alignment), `lib/source.js` (reference parsing flags, detection, merging, cue cutting); `lib/youtube.js` reduced to `parseVideoId`; `lib/analysis.js` (no sentence-end phase), `public/segment.js` (units v3 and merge; v1/v2 kept), `server.js` (new `POST /api/candidates`; `/api/transcript` with the optional reference and the confirmed candidates; `/api/speakers` reuses them), `public/index.html` and `public/app.js` (merged tab, progress stages); deleted: `lib/whisper.js`, `lib/sentence-ends.js`, `scripts/bench-whisper.js`, `scripts/spike-whisper-names.mjs`, their tests.
- Dependencies: remove `whisper-cpp-node` (and its platform packages) and `youtube-transcript`; add `opencc-js` (pure JavaScript). `ffmpeg-static`, yt-dlp and `youtubei.js` stay.
- Cost and data: about $0.10 per audio hour through OpenRouter; the audio of the video is sent to the model provider through OpenRouter, and the page says so.
- Behaviour: new transcripts have punctuated cue text and units of about 25 characters; existing runs open as before. `README.md` and `AGENT.md` change (the Whisper, GPU and caption sections go).
- Risks measured in `experiment.md`: MAI's strong marks catch about 59% of the human sentence ends (some units stay long), 12% of its cuts are mid-clause, its whole-debate text error rate is about four points above Breeze-25, and conversion from Simplified can pick the wrong Traditional form for rare words.
