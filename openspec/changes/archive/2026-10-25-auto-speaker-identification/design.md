# Design

## Context

`POST /api/speakers` already sends the whole transcript to an OpenRouter LLM (Nemotron 3 Ultra free) and gets back turn boundaries plus corrections (`identify` in `lib/speakers.js`, with validation, schedule parsing and the correction filter). `lib/videometa.js` returns the title and description, `buildWhisperPrompt(names)` exists in `lib/whisper.js`, and the client already calls the endpoint, applies corrections from the raw cues and gates the Analyze button. What is still missing is automatic candidate discovery (candidates are still typed into an editor), passing names to Whisper, and removing the editor. Experiments on the target debate (`Uu0abOLw5bs`, 98 minutes, 1,666 cues, nine 10-minute candidate turns, description with the schedule) are recorded at the end of this file. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One LLM call splits the speakers and corrects candidate names; the Jev classification follows directly.
- Candidates found automatically, so the candidate editor can go.
- A pure, testable validation layer independent of the model.

**Non-Goals:**
- No audio analysis (voice diarization), no trimming of non-debate content.
- No hand editing of speakers or candidates; no general proofreading; no change to Jev classification.

## Decisions

1. **OpenRouter via `fetch`, server-side only** (the key never reaches the browser). Model from `OPENROUTER_MODEL`, default `nvidia/nemotron-3-ultra-550b-a55b:free`; the free tier has intermittent empty replies and 404s, so calls retry with backoff and failures are reported clearly (the empty-reply error includes finish reason and token counts). `OPENROUTER_EXTRA_BODY` can inject request fields for experiments.
2. **Video metadata and schedule on the server** (`lib/videometa.js`, `parseSchedule`, both done). The browser sends `videoId`, never prompt text.
3. **Candidate discovery first, before Whisper.** Tier 1: a small call with only the title and description. Tier 2: only when tier 1 finds nobody or there is no description (pasted text): the first ~8 minutes of the transcript. Output `{candidates:[{name, number|null}], moderator}`; ids `c1..cN` in the listed order. Validation (pure, tested): the name, with honorifics stripped (先生/女士/委員/主任委員/候選人), must occur literally in the text read; de-duplicate; cap 12; `number` only if the text states it. Zero candidates → 502 "找不到候選人". Tier 1 needs no transcript, so for YouTube it runs before Whisper and its names feed `buildWhisperPrompt`.
4. **The split call and its result format (the format below replaces the old boundaries-only `turns` list):** the whole transcript, one line per cue `index|mm:ss|text`, with the candidates listed as `candidate_1: 侯友宜`, `candidate_2: …`, the host's name, the title, the description (marked untrusted) and the parsed schedule as hints. Temperature 0. No windowing (an 8-window version was slower and produced a phantom turn at a seam). Transcripts are capped (`MAX_SPEAKER_CUES`, 6,000 cues). The model must answer with exactly this JSON:

   ```json
   {
     "segments": [
       { "speaker": "host",        "from": 0,   "to": 19,  "trimmed": false, "reason": null,             "note": "opening, rules, introduces candidates" },
       { "speaker": "candidate_1", "from": 20,  "to": 245, "trimmed": false, "reason": null,             "note": "round 1 speech" },
       { "speaker": "host",        "from": 246, "to": 251, "trimmed": false, "reason": null,             "note": "calls the next candidate" },
       { "speaker": "other",       "from": 1661, "to": 1665, "trimmed": true, "reason": "advertisement", "note": "ad after the closing remarks" }
     ],
     "corrections": [ { "from": "同友宜", "to": "侯友宜" } ]
   }
   ```
   The model returns cue indices (`from`/`to`, inclusive), **not** times and not `state`: the server numbers the segments (`state` 1, 2, 3, …) and fills `time: { start, end }` (seconds, from the first cue's start to the last cue's end) so the model never does time arithmetic. The server's response therefore has the shape the user asked for: `{ state, speaker, from, to, time:{start,end}, trimmed, reason, note }` per segment. `note` is optional free text for display (at most about 80 characters); there is no model-reported confidence because LLM confidences are unreliable.
5. **Validation (pure, tested; replaces `validateTurns`):**
   - Segments: a non-empty array; each `from`/`to` an integer with `0 <= from <= to < N`; sorted, the first starts at 0, the last ends at `N-1`, and each starts right after the previous ends (no gaps, no overlaps); `speaker` is `host`, `other` or `candidate_K` with `1 <= K <=` number of candidates; `trimmed` is a boolean; `trimmed: true` needs a non-empty `reason`; `note` and `reason` are trimmed to length and treated as plain text.
   - Corrections: kept only if `from !== to`, `from` occurs in the transcript, `to` is an identified candidate name (host and other people are not corrected), lengths differ by at most 2, `from` shares at least one character with `to` and `to` is the candidate it resembles most (a live run proposed `科市長 → 侯友宜`, which would have attributed another candidate's name), at most 50; titles (先生, 女士, 小姐, 市長, 主席, 委員…) are kept: the correction is split into a leading title, the name and a trailing title, only the name part is replaced and the title of the text is carried over (`奈清德先生` → `賴清德先生`, `同友宜市長` → `侯友宜市長`), a title the model adds that differs from the text's title rejects the correction, and the name part must be exactly a candidate name; a surname-plus-title address (one character plus a title, `耐先生`) is kept in that form and replaced by the candidate's surname and the same title (`賴先生`), only when that surname belongs to exactly one candidate (a single character cannot be compared by shared characters, so this form relies on the model's judgment of the sound, e.g. `耐`≈`賴`; `科市長` could be mis-assigned to the wrong surname, and the correction list on the page makes every such fix visible); invalid corrections are dropped silently.
   - Invalid segments retry up to 2 times with the error appended, then the split fails atomically (nothing applied). Adjacent segments with the same speaker and the same trim flag are merged after validation.
6. **Applying corrections (done):** the server returns corrections with counts; the client always recomputes `S.cues` from `S.rawCues` (a re-split never compounds), keeps `cue.orig`, and lists "已校正：from → to（N 處）". Jev analysis uses the corrected cues.
7. **Endpoint:** `POST /api/speakers { videoId?, cues }` streams NDJSON progress (`candidates`, then `speakers`) and returns `{ candidates, moderator, segments, speakers, trimmedSeconds, corrections, model, usedMeta }` where `segments` is the list described in decision 4 and `speakers` is the per-cue array derived from it (`host`→`mod`, `candidate_K`→the K-th candidate id, `other`→`other`); any `candidates` in the request body are ignored; client disconnect aborts the upstream request.
8. **Client (trimmed parts are shown, not removed):** cues keep a `trimmed` flag and `trimReason` from their segment; trimmed cues stay in `S.cues`, are rendered dimmed with a "建議略過：<reason>" label, the timeline draws trimmed segments hatched, and a line under the legend says "AI 建議略過 N 段，共 X 分 Y 秒（原因…）". `buildSentences`/the analyze step skip sentences whose cues are trimmed, and the analysis summary says how many were skipped. `who('other')` renders as "其他" in gray. After load call the endpoint, show the stage and an elapsed-time counter (the call takes minutes), keep Analyze disabled until the split succeeds (the sample ships its own data), and render read-only candidate chips under the legend. Remove the candidate editor and everything tied to it (rows, `#add-cand`, remove buttons, `renderCandRows`, number/name inputs, `markSplitStale`, the number/name hint, the "候選人" fieldset). `cands()` works from `S.candidates` with `number` possibly null (badge = speaking order, label = name; verify `lib/questions.js` and `lib/jev.js` accept a null number). Step 1 is renamed "影片來源".
9. **Name hint for Whisper (done: `buildWhisperPrompt`; wiring pending):** at most 8 names, 120 characters; `fetchTranscript({ names })` passes the tier-1 names to Whisper; with no key or no names Whisper runs with the plain prompt. Captions cannot take a hint and rely on the correction step.
10. **Pasted and sample sources** send no `videoId`, so no metadata is used; pasted text uses tier 2; the sample uses its stored candidates and speakers.

## Risks / Trade-offs

- [The single call takes 12–21 minutes on the free model, and the free tier is flaky (empty replies, 404s, rate limits)] → progress with elapsed time, retries with backoff, clear errors, and a paid model id can be set in `OPENROUTER_MODEL`.
- [A wrongly detected candidate list cannot be hand-fixed] → re-split; names must appear in the text; accepted by the user.
- [A description that lists the wrong people (guests, anchors) as candidates] → host and monitors come back separately and are excluded; a listed person with no turns is shown with no speech.
- [Description schedule wrong or about another event] → used as a hint only.
- [Prompt injection through the description or transcript] → server-side fetch, truncation, delimiters, strict output validation (known ids only, corrections must target candidate names).
- [A correction rewrites a legitimate string] → bounded length difference, cap on count, shown with counts, originals kept.
- [Long free-model latency makes re-splitting costly] → results are not cached in this change; `record-analysis-runs` will save the split so it need not be repeated.

## Migration Plan

Server and client ship together. `.env` needs `OPENROUTER_API_KEY` (already documented). Rollback is reverting the change.

## Spike findings

**Text-only LLM call (task 1.2)** — model `nvidia/nemotron-3-ultra-550b-a55b:free` (id from OpenRouter's models list; it does not list `response_format`, so none is sent and replies are parsed tolerantly).
- Sample (117 cues, fictional): 117/117 correct, 92 s.
- Target debate, one call over the whole transcript: 1,295 s including Whisper; all nine candidate turn starts within about 10 s of the schedule; no phantom turn. Later no-hint runs took up to about 21 minutes (about 46k reasoning tokens) and the free tier sometimes returned empty replies. 8 overlapping windows (abandoned) were slower and produced a phantom turn at a seam.

**Whisper name hint (task 1.4)** — first 30 minutes, with and without `…出席人員：侯友宜、賴清德、柯文哲、李進勇、王韻茹。` (one run each, indicative):

| | without names | with names |
|---|---|---|
| Candidate names written correctly | 11 | 12 |
| Wrong candidate-name forms | 7 (奈清德, 耐清德 ×2, 同友宜, 柯兆佩, 李婉玉, 耐先生) | 5 (奈青德 ×3, 何友宜, 李婉玉) |
| Host 李進勇 / monitor 王韻茹 | 0 / 0 right | 1 / 1 right |

The hint fixes host and monitor names but only reduces candidate errors, so candidate-name correction stays.

**Other models for the split (text path, no hints)**: Jev start-only per cue: 9/9 turn starts, 98.5% match with the schedule, 45 s, about 6 cents, but one run had a false start that relabeled a whole turn (a 15 s debounce fixed it: 78.8% → 95.7%); Nemotron 3.5 Lightning (free): reasoning off 3/9 starts (79.7%), reasoning on returned nothing; Nemotron 3.5 Content Safety: unusable (a safety guard answering only "User Safety: safe"); Nemotron 3 Super free: provider 404.

**Voice split (diarization, `sherpa-onnx-node`) — evaluated, not adopted**, 98-minute audio, speaker count forced to 4: it returned 3 voice groups — the host (231 s plus an 18 s group), and **one group holding all three candidates** (34% / 33% / 32%). All 9 candidate starts were found within 3 s and all 9 host-takes-over points within 6 s, with only 3 other voice changes in the video. Naming each voice turn from Jev's earlier "who is called to speak" answers (last call within 90 s before the turn) named 9/9 turns correctly for both a clean and a false-start Jev run, 99.2% per-second agreement with the schedule. Speed: about 44 s per 10 minutes of audio on CPU when run alone (about 13 minutes for the full file when another job ran alongside; two diarizations at once were extremely slow). `provider: 'coreml'` was accepted but gave no speedup (47.0 s vs 44.2 s on a 10-minute slice). The advertisement after the closing remarks is the likely reason the forced 4-cluster run used a cluster on something other than a candidate.

Why it was not adopted: the user chose to keep the plan to one LLM call for the split and name correction followed directly by the Jev classification. Diarization was accurate for host/candidate boundaries but costs minutes of CPU, a native dependency and model downloads, and cannot tell the candidates apart. The experiment scripts (`scripts/spike-jev-speakers.mjs`, `scripts/spike-jev-changes.mjs`, `scripts/spike-jev-stage2.mjs`, `scripts/spike-split-models.mjs`, `scripts/spike-whisper-names.mjs`) stay in `scripts/` as references; a possible later improvement is to feed voice turns into this same call.

## Findings with the new result format and candidate discovery (tasks 1.3 and 1.5)

- **Segments format (task 1.5), target debate, 1,666 cues, title and description given:** one call took **59 s** (earlier boundaries-only calls took 12–21 minutes; the new prompt names the candidates and the host explicitly, and the free tier happened to be fast, so treat the time as a lucky/typical-best result and keep the elapsed-time counter). Result: 19 segments (host, then candidate_1/2/3 for three rounds, host closing), every candidate segment starting within a few seconds of the description's schedule (for example 155 s, 766 s, 1,378 s, 1,990 s), no phantom turns, four candidate-name corrections (奈清德, 耐清德, 賴子齊, 何友宜), nothing flagged for trimming. The advertisement at the end of the video has no Whisper text, so "flagged as trimmed" could not be exercised live on this transcript; it is covered by the validation and stub tests. On the sample: 117/117, 13 segments, notes in Traditional Chinese.
- **Candidate discovery (task 1.3):** tier 1 (title and description only) took 16.5 s and returned 侯友宜, 賴清德, 柯文哲 in speaking order plus the host 李進勇. Tier 2 (transcript opening only, no metadata, as for a pasted transcript) took 2.8 s and returned the same three candidates; it read the host as 李靖勇, the Whisper misspelling, because that is what the transcript says. Neither tier invented names; ballot numbers stayed null because the text gives none.

## End-to-end result in the browser (tasks 3.7 and 5.2)

Target video typed into the page with no candidate entered (a fresh Whisper run with the name hint gave 1,934 cues): candidates 侯友宜, 賴清德, 柯文哲 shown read-only with the same colors as their turns; 19 segments, each candidate about 30:00 in total; five misspellings of 賴清德 fixed (奈清德 ×2, 乃清德, 奈青德 ×4, 賴子齊, 賴進零); nothing flagged for trimming (the advertisement has no transcript text); 702 candidate sentences ready for Jev. With no key: the "缺少 OPENROUTER_API_KEY" message, transcript shown unsplit, Analyze disabled. A stubbed response that flags an advertisement segment showed it dimmed with its reason and the analysis skipped it.

