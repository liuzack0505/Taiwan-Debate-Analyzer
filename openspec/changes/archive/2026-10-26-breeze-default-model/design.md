# Design

## Context

`lib/whisper.js` picks one model for everything: `modelName()` returns `WHISPER_MODEL` or `large-v3-turbo`, `ensureModel(onProgress)` returns its path or downloads `ggerganov/whisper.cpp` `ggml-<name>.bin` (size check, `.part` file, progress events), and `transcribeVideo` decides `zh` (title has CJK, or no title) only after the model is loaded. The prompt (`buildWhisperPrompt`) is a Traditional sentence plus candidate names. See proposal.md for why the default model changes.

## Goals / Non-Goals

**Goals:**
- Chinese audio is transcribed by Breeze by default, with no manual steps beyond the automatic download.
- A third-party model file is only accepted if it matches a pinned SHA-256.
- Non-Chinese audio and users who set `WHISPER_MODEL` behave as before.

**Non-Goals:**
- No post-hoc Simplified-to-Traditional conversion, no prompt/chunk experiments (measured, not needed).
- No change to chunk length (600 s), the name hint, or how cues are normalized.

## Decisions

1. **Model table.** A small constant table in `lib/whisper.js`: `{ 'large-v3-turbo': { url: <ggerganov url>, file: 'ggml-large-v3-turbo.bin' }, 'breeze-asr-25': { url: 'https://huggingface.co/BRlin/Breeze-ASR-25-ggml/resolve/main/ggml-breeze-q8_0.bin', file: 'ggml-breeze-q8_0.bin', sha256: '669eb226a0e23b42465a6d2f60ce1902fbd534e19faab59511730420eb25e90d' } }`. `modelName(zh)` returns `WHISPER_MODEL` if set, otherwise `breeze-asr-25` for Chinese and `large-v3-turbo` otherwise (`DEFAULT_MODEL` stays the general one, `ZH_MODEL = 'breeze-asr-25'`). Names not in the table keep today's behaviour (`ggml-<name>.bin` from the whisper.cpp repo, or a path).
2. **Language first.** `zh` is decided before `ensureModel(onProgress, zh)`, so the right file is chosen and downloaded.
3. **Checksum.** After a download of a table entry that has `sha256`, the `.part` file is hashed (streaming) before the rename; a mismatch deletes it and throws a `WhisperError` that names the file and says the download is not the expected one. An already cached file is trusted (size is checked as today); hashing 1.6 GB on every run is not worth it. The pinned value equals the hub's checksum for the file, and was computed on the file used for the measurements.
4. **Prompt unchanged.** Breeze gave identical output for four different prompts and name lists, so the prompt is harmless; it stays because turbo (non-Chinese fallback and `WHISPER_MODEL` overrides) uses it.
5. **No punctuation downstream.** Breeze writes almost no punctuation (3 periods in 2,078 cues; a prompt with punctuation did not change it). The sentence builder must not depend on it; this is handled by the `merge-short-sentences` change.

## Risks / Trade-offs

- [Third-party conversion] → pinned checksum; the model is Apache-2.0 and the original is MediaTek's; the conversion is not official.
- [1.6x slower, 1.66 GB more disk] → accepted; turbo is still available through `WHISPER_MODEL`.
- [One debate measured] → the numbers in the proposal are from one 98-minute debate and two 10-minute windows; more videos should be spot-checked.
- [Breeze text differs from turbo in places] → sampled differences read better in Breeze, but they have not been checked against the audio by a person.
- [Breeze is trained for Taiwanese Mandarin; Chinese audio in other accents or Cantonese] → `WHISPER_MODEL=large-v3-turbo` overrides it.

## Migration Plan

No data migration. Users who already have the turbo model keep it for non-Chinese audio; the first Chinese transcription downloads Breeze (1.66 GB). Rollback is reverting the change.

## Open Questions

- None blocking.
