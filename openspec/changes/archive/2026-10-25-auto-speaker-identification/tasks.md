# Tasks

## 1. Pure logic and spikes

- [x] 1.1 Add `lib/speakers.js` pure parts: `validateTurns`, `expandTurns`, `parseSchedule` (using the exact schedule block from the target video's description as a fixture) and `filterCorrections`; verify with `npm test` unit tests for unknown id, out-of-range, unsorted, empty, `H:MM:SS` and `M:SS` times, hallucinated correction target, absent correction source, and length-difference limit
- [x] 1.2 Write the OpenRouter client and prompt for the split call, find the Nemotron 3 Ultra (free) id, and spike it on the sample and the target debate; record the findings in design.md
- [x] 1.4 Measure the Whisper name hint (`buildWhisperPrompt`, `scripts/spike-whisper-names.mjs`); numbers and the decision are in design.md
- [x] 1.3 Add the pure candidate helpers to `lib/speakers.js` (`stripHonorific`, `validateCandidates` with the literal-appearance, de-dup, cap-12 and number rules, `openingCues` for the first ~8 minutes) with unit tests (your exact description block, an invented name, an honorific, a duplicate, number handling); then write the two discovery prompts and spike them on the target video (tier 1) and on a pasted-style transcript with no metadata (tier 2); record accuracy and latency in design.md

- [x] 1.5 Replace `validateTurns`/`expandTurns` with `validateSegments` and `segmentsToSpeakers` for the new result format (contiguous cover of all cues, speaker names `host`/`candidate_K`/`other`, `trimmed` with a required `reason`, merging of equal neighbours, server-filled `state` and `time`) with unit tests (gap, overlap, wrong first/last cue, unknown speaker, `candidate_K` out of range, trimmed without reason, merge, times taken from the cues); then change the split prompt and `identify` to the new format and re-check it on the sample and the target debate (advertisement flagged, nine candidate segments right); record the result in design.md

## 2. Server

- [x] 2.1 Add `lib/videometa.js` (title and description via the shared `youtubei.js` client, in-memory cache, never throws) and verify it returns the schedule-bearing description for the target video
- [x] 2.2 Add `POST /api/speakers` (NDJSON progress, abort on disconnect, input cap, `videoId` metadata fetch, missing-key error naming `OPENROUTER_API_KEY`, validation retry and 429 backoff, atomic result, corrections with counts)
- [x] 2.3 Add tests with a stubbed model: sample accuracy, correction filtering end to end, missing-key path (`npm test` passes without network)
- [x] 2.4 Add `identifyCandidates` (tier 1 then tier 2) and call it first in `POST /api/speakers`: new response shape with `candidates` and `moderator`, a `candidates` progress event, a clear 502 when none are found, stubbed-model tests for each tier and the not-found error, and the old `candidates` request field ignored; verify with curl on the target video, on a pasted transcript, and on a source with no candidates
- [x] 2.5 Run tier-1 candidate discovery before Whisper for YouTube sources and pass the names through `fetchTranscript({ names })` to `transcribeVideo`; verify with a stubbed discovery that the prompt reaches Whisper, and that no key still transcribes

## 3. Client

- [x] 3.1 Call the endpoint after transcript load and on a "重新切分" button, with progress and error text, unsplit display while loading, and the analyze button disabled until success
- [x] 3.2 Apply corrections to cue text (keeping `orig`), show the "已校正：from → to（N 處）" summary, and recompute from original text on re-split
- [x] 3.3 Remove the per-turn dropdowns, the `change` handler, `#redetect`, and unused `detectSpeakers`/`setSpeakerFrom`/`parseNum`
- [x] 3.4 Mark the split stale when candidates change *(superseded by 3.8, which removes the candidate editor and with it this prompt)*
- [x] 3.5 Embed `speakers` in `public/sample.json` via `scripts/make-sample.js`
- [x] 3.6 Show the external-processing notice and the missing candidate number/name hint *(the hint is superseded by 3.8)*
- [x] 3.7 Send only `cues` and `videoId` to `/api/speakers`, read `candidates` and `moderator` from the response into state, show the `candidates` then `speakers` stages with an elapsed-time counter, and surface the "找不到候選人" error in the split status; verify with the target debate (侯友宜, 賴清德, 柯文哲 identified) and with the key removed
- [x] 3.8 Remove the candidate editor from the page and `app.js` (rows, `#add-cand`, remove buttons, number/name inputs, the `請至少填一位候選人` check, `markSplitStale`, the number/name hint, the "候選人" fieldset in `index.html`, dead CSS), rename step 1's heading to "影片來源", and make `cands()` work from `S.candidates` with a null `number`; verify with `grep` that no editor code remains and that sample, pasted-transcript and YouTube sources all load, split and analyze
- [x] 3.10 Show trimmed segments instead of removing them: keep the `trimmed`/`trimReason` flags on cues, render trimmed cues dimmed with "建議略過：<reason>", hatch them on the timeline, add the "AI 建議略過 N 段，共 X 分 Y 秒" line, make the analysis skip sentences in trimmed segments (and say how many), and render `other` as "其他" in gray; verify with a stub response that flags the last segment (cues stay, dimmed; the analysis skips them; the raw cues are unchanged)
- [x] 3.9 Render the read-only detected-candidates line (colored chips, flag a candidate with no speech) under the legend, and make the sample's stored candidates feed it; verify the chips and colors match the transcript turns

## 4. Docs

- [x] 4.1 Document `OPENROUTER_API_KEY`/`OPENROUTER_MODEL`, the free-model caveats, the privacy notice, metadata use and name correction, the removal of manual editing, and the offline sample in `README.md`, `AGENT.md` and `.env.example`
- [x] 4.2 Update `README.md`, `AGENT.md` and the in-page text for automatic candidate discovery (title/description first, transcript opening as fallback, no candidate entry, how to re-run, the elapsed-time note); verify no text still tells the user to fill in candidates

## 5. Integration

- [x] 5.1 End-to-end of the split (old boundaries-only format; re-checked by 1.5 after the format change) on the long Whisper debate (turns reasonable, no phantom turns, names corrected, analysis on corrected text)
- [x] 5.2 End-to-end for candidate discovery: with no candidate entered, run the target video (tier 1), a pasted transcript of a debate (tier 2) and a video whose description names nobody on a non-debate clip (expect the clear error); confirm the chips, colors and analysis labels
