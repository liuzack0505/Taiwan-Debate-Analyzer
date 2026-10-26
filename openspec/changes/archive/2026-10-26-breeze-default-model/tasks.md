# Tasks

## 1. Model choice

- [x] 1.1 In `lib/whisper.js` add the model table (turbo, Breeze with URL, file name and pinned SHA-256), `ZH_MODEL`, `modelName(zh)` and `modelPath`/`ensureModel` taking the language; `WHISPER_MODEL` overrides; verify with unit tests: Chinese gets Breeze, non-Chinese gets turbo, the env override wins for both, an unknown name keeps the old path rules
- [x] 1.2 Decide `zh` before the model is loaded in `transcribeVideo` and pass it to `ensureModel`; verify with a test using a fake binding and a stubbed model path that a Chinese title loads the Breeze file and an English title loads the turbo file

## 2. Verified download

- [x] 2.1 Hash the `.part` file when the table entry has a `sha256`; on a mismatch delete it, do not rename, and throw a `WhisperError` that names the file; verify with tests using a local HTTP server: a file with the right hash is cached, a wrong file is deleted and the error is raised, a cached file is used without any request

## 3. Check and document

- [x] 3.1 Run the real pipeline once on a short Chinese clip with the cached Breeze file (no download) and check that the cues have `via: 'whisper'`, are Traditional (no Simplified-only characters) and are ordered; verify by recording the clip, the time and the Simplified share in the final report
- [x] 3.2 Update `README.md` (default model by language, download size 1.66 GB, speed, `WHISPER_MODEL` override, no punctuation from Breeze) and `AGENT.md` (`lib/whisper.js` model table and checksum); verify the documented file name, size and variable match the code
