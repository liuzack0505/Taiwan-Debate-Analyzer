## Why

The final transcript should be Traditional Chinese, but the default speech model (Whisper `large-v3-turbo`) writes parts of a Chinese debate in Simplified characters. In the saved 98-minute debate 4.41% of the Chinese characters are Simplified-only, concentrated in a few 10-minute chunks (15.8% and 21.6% in the worst two). Measured cause: when Whisper's quality checks fail on a 30-second window it re-decodes with random sampling (temperature fallback), and the sampled text ignores the soft Traditional prompt. Prompt, shorter-chunk and carry-over variants did not fix it (best 3.8% and 0.0% on the two worst windows, with the shortest chunks costing 15-55% more time), and turning the fallback off made Whisper loop on repeated phrases and drop 265 s of text.

`Breeze-ASR-25` (MediaTek, Whisper-large-v2 fine-tuned for Taiwanese Mandarin, Apache-2.0) does not have the problem. On the same debate: 0.02% Simplified-only characters (turbo: 4.41%), no repeat loops, no missing stretches, candidate names right 30 of 31 times (turbo: 21 of 34), and the same output whatever name list is given. Its output agrees with turbo on 96% / 87% of the characters in two clean 10-minute windows, and the sampled differences read better in Breeze. It transcribes the 98-minute debate in about 17 minutes (turbo about 11).

## What Changes

- **Breeze is the default model for Chinese audio.** The file is `ggml-breeze-q8_0.bin` (1,656,129,708 bytes, 8-bit) from the community conversion `BRlin/Breeze-ASR-25-ggml` on Hugging Face. It is downloaded on first use to the same cache folder as the other models, with the same progress reporting.
- **The download is verified.** The file's SHA-256 is pinned in the code (`669eb226…e90d`, equal to the hub's checksum for the file); a download that does not match is deleted and fails with a clear message, because the file is a third-party conversion.
- **`large-v3-turbo` stays for non-Chinese audio** (Breeze is Chinese-only fine-tuned). `WHISPER_MODEL` still overrides the choice for every language.
- **Known consequence:** Breeze writes no punctuation. Sentence ends are found by Jev in the `merge-short-sentences` change (units version 2), which this change relies on.
- Requirement text: the Chinese transcript must be Traditional Chinese (replacing "Traditional or Simplified").
- Out of scope: converting Simplified to Traditional after the fact (not needed with Breeze; can be added later if another model is used), pasted transcripts, Simplified-only caption tracks, Taiwan vocabulary conversion.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `audio-transcription`: Chinese audio is transcribed with a Traditional-Chinese model and comes out as Traditional Chinese; the model file is checked against a pinned checksum; non-Chinese audio keeps the general model.

## Impact

- Code: `lib/whisper.js` (model choice by language, Breeze download URL and checksum check, the language decision moves before the model is loaded), tests, README/AGENT.md.
- Dependencies: none.
- Disk and time: a second model of 1.66 GB in the cache (the turbo model stays for non-Chinese audio); Chinese transcription about 1.6x slower than turbo.
- Existing saved runs keep their stored transcript; the change affects new transcriptions only.
- Risk to note: only one debate has been measured, and the listed differences from turbo (63:38, 69:18, 66:44, 67:08, 29:34, 23:12) were not checked against the audio by a person.
