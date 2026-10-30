# AGENT.md

Guide for coding agents working on this repo. Read this before changing anything.

## What this project is

A local web app that analyzes Taiwanese election platform presentations (政見發表會).
The user pastes a YouTube URL (and optionally a reference transcript); the app finds the candidates (the user confirms them), transcribes the video's audio with a cloud model into punctuated cues, lets the user mark who speaks when, cuts sentences at strong punctuation, classifies each sentence with **Jev** (TypeSafe AI's decision model), and shows
per-candidate statistics: how much each candidate self-promotes / attacks / defends, who
attacks whom, and which criticisms each candidate answered and how.

The classification scheme is Benoit's Functional Theory of Political Campaign Discourse
(acclaim / attack / defense × policy / character), with defense strategies from Benoit's
image repair theory.

The owner is a Traditional Chinese speaker in Taiwan. **All UI copy is Traditional Chinese
(zh-Hant-TW).** Code comments may be Chinese or English.

## Commands

> **Migration in progress** (OpenSpec change `rewrite-in-sveltekit`): the app is moving to SvelteKit (Svelte 5, TypeScript, `adapter-node`). The old page has been deleted; its code is the porting reference at commit `7b3d65a`. The server is done: everything is in `src/` (`src/lib/server/`, `src/lib/shared/`, `src/routes/api/`); the pages are being rebuilt.

```bash
npm install
npm run dev        # Vite dev server
npm run build      # build the app into build/
npm start          # run the built app: http://localhost:3000 (PORT overrides); refuses without a build
npm run check      # svelte-check (TypeScript)
npm test           # Vitest (test/**/*.test.ts, builds once first; SKIP_BUILD=1 skips)
npm run sample     # regenerate static/sample.json and scripts/sample-truth.json
```

Node 22.17+ (SvelteKit 3 needs it). ES modules everywhere (`"type": "module"`). **Test runner: Vitest** (chosen because Svelte component tests and `#lib` imports need Vite). Server and shared modules import each other with relative `.ts` paths so `scripts/` can run them with Node's type stripping; routes and components import them as `#lib/...` (package.json `imports`, SvelteKit 3 replaced `$lib`).

Without `TYPESAFE_API_KEY` (or with `MOCK=1`) the server runs in **mock mode**: a keyword
classifier in `src/lib/server/mock.ts`. Use it to test UI changes. Its output is deliberately crude and
says nothing about real accuracy.

## File map

| File | Role |
|---|---|
| `src/routes/api/**/+server.ts` | The API (SvelteKit endpoints, one file per route; same paths and bodies as the old Express server, except the transcription job). `src/hooks.server.ts` runs `recoverInterrupted()` once per process. `src/lib/server/http.ts`: `readBody`, `respond` (status + `{ error }`). `src/lib/server/env.ts` loads `.env` for modules that read settings at load time. `src/lib/server/state.ts`: all in-memory state on `globalThis` so a dev reload keeps running jobs. `src/lib/server/transcription.ts`: the transcription job (202 → progress → cancel). `src/lib/server/assignment.ts`: speaker assignment helpers. |
| `src/lib/server/questions.ts` | **Every Jev question, criterion and threshold lives here.** Label maps for the UI also live here and are served via `/api/config`. |
| `src/lib/server/source.ts` | The one source form. `buildTranscript({ url, reference, candidates, moderator, ... })` returns `{ videoId, title, cues, via, cost, reference }`; `mergeSources(reference, cloud)` picks text / timestamps / punctuation each from the best source (`via`: `cloud`, `reference`, `reference+cloud`); `downloadWav` (yt-dlp + ffmpeg). Audio and cloud ASR are skipped only when the reference has both timestamps and sentence punctuation. |
| `src/lib/server/cloud-asr.ts` | OpenRouter `POST /api/v1/audio/transcriptions` (`OPENROUTER_AUDIO_ENDPOINT`, model `TRANSCRIBE_MODEL`, default `microsoft/mai-transcribe-2`): `planChunks` (~120 s chunks cut at quiet points via ffmpeg silencedetect; 60 s per-request limit), `transcribeAudio` returns `{ chars, breaks, cost }`, keyword hints (`buildKeywordHints`, at most 30 names; a 400 retries the chunk without them), retries on 429/5xx. |
| `src/lib/server/cues.ts` | `cuesFromChars`: cloud chars to cues cut at every mark of `，。？！、；：`; `toTraditional` (OpenCC `cn` to `tw`, keeps 臺). |
| `src/lib/server/align.ts` | `alignChars(a, b)`: unique n-gram anchors + LCS for small gaps; gives an untimed reference the cloud's times. |
| `src/lib/server/analysis.ts` | The analysis background job: `buildItems` (sentences from saved files + fingerprint), `startAnalysis(runId,{mode})`, `cancelAnalysis`. `ANALYSIS_BATCH` / `ANALYSIS_BATCH_DELAY_MS` exist for tests. |
| `src/lib/server/jev.ts` | Jev HTTP client (retries on 429/529 with backoff), concurrency pool, `classify()` and `link()`. Falls back to mock. |
| `src/lib/server/mock.ts` | Keyword-based fake classifier and bigram-overlap fake linker. |
| `src/lib/server/runs.ts` | Analysis runs on disk: `data/<uuid>/{run.json,transcript.json,speakers.json,analysis.json}` (`DATA_DIR` overrides). `createRun`, `listRuns`, `getRun`, `setStage` (409 if the step or a later step is running), `setProgress` (memory only, see below), `liveProgress`, `updateStageFile`, `discardStageFile`, `completeStage` (data may be a function of the current file), `recordStage` (wraps a step: running → done+result, or failed incl. abort), `recoverInterrupted` (startup). UUID-only ids, path containment, atomic writes (temp file + rename; `writeJson` retries the rename on `EPERM`/`EBUSY`/`EACCES` up to `RENAME_RETRIES` = 65 times, about 3 s, because Windows refuses to replace a file another program has open; then it throws the original error), per-run write queue. **Live progress of a running step is memory-only** (`live` map, set by `applyStage` when a step becomes running and cleared when it is done/failed, after the files are written): `setProgress` never touches a file, `getRun`/`listRuns` fill it in, and `run.json` on disk never has `progress`. Do not poll the run files from the page while a step runs — on Windows the reads block the saves. Finishing a step resets every later step (state and file). |
| `src/lib/server/youtube.ts` | `parseVideoId` only. Captions are no longer fetched. |
| `src/lib/server/ytdlp.ts` | Self-managed yt-dlp binary (downloaded to `~/.cache/debate-analyzer/bin/` on first use; `YT_DLP_PATH` / `YT_DLP_DIR` override). Audio only. |
| `src/lib/server/innertube.ts` | Shared lazy `youtubei.js` client (video title/description only). |
| `test/` | `npm test` (node:test). Must stay green. |
| `src/lib/shared/segment.ts` | Pure functions shared by browser and Node: speaker detection, turn grouping, `findCueIndex` (time → cue), `applyCorrections` (name fixes on cue text), sentence splitting, pasted transcript parsing, time formatting. `buildSentences(cues, speakers, { version, ends, marks })`: version 1 = punctuation/pause/length (the old builder, used by analyses saved before units existed and in mock mode); version 2 = cut from Jev's per-cue sentence-end probabilities (kept only to rebuild old analyses; `END_P` 0.7, `UNIT_MIN` 40, `UNIT_CAP` 70); version 3 (`CURRENT_UNITS = 3`, `buildUnitsV3`) = end at a strong mark (`。？！` + optional closing quote) or a speaker change, no length cap, no cut at commas, then units under `MIN_UNIT_CHARS` (10) merge into the next unit of the same speaker, else the previous one, never across speakers. Also `parseReference`, `hasSentencePunctuation` (at least one of `。？！` per 100 chars), `stripSpeakerLabel`. A saved analysis stores `units` (missing = 1), and `ends`/`marks` for v2; the browser and `buildItems` rebuild the same units from them, so the fingerprint and ids match. New or restarted analyses are refused (409) for transcripts without sentence punctuation. |
| (old page, deleted; port reference `git show 7b3d65a:public/app.js`) | All front-end state and rendering (template strings + event delegation). Video↔transcript sync lives here: YouTube IFrame Player API, 250 ms poll of `getCurrentTime()` → `findCueIndex` → `.line.current`, follow mode that pauses on user wheel/touch/scrollbar drag. Clicking a sentence's text seeks. Source form: `#yt-url` + `#reference`; "找候選人" → `POST /api/candidates` fills the editor `#pre-cands` (`S.pre`, `readPre`/`renderPre`); "開始轉錄" → `POST /api/transcript` (NDJSON progress via `progressText`). Speaker flow: `runSplit()` (reuses the confirmed candidates) → `POST /api/speakers` (NDJSON) → `S.candidates` + `S.turnMarks`; the user edits `S.turnMarks` (the "換人" menu, `setMark`/`removeMark`, the candidate editor) through `editAssignment()`, which re-derives `S.speakers`/`S.segments`/`S.cues` (`applyTurnMarks()`, always from `S.rawCues`) and saves with `PUT /api/runs/:id/speakers` (debounced). Clicking a sentence's text (when `canEditSpeakers()`) opens `#turn-menu`; choosing a speaker is `placeTurnPoint()` (a turn point: the sentences before keep their speaker, the new one holds until the next point; on an existing point it changes that point). A turn that begins at a turn point has a clickable `.turn-head[data-point]` banner that calls `removeTurnPoint()`; the first turn's banner (`[data-first]`) opens the menu for cue 0 to choose who speaks first; dragging a banner onto a `.line` calls `moveTurnPoint()` (range from `turnPointRange()`: strictly between the neighboring points; native drag and drop handlers on `#transcript`); `tidyMarks()` drops points that repeat the previous speaker; all three are in `src/lib/shared/segment.ts`. The timestamp button always seeks. Note `S.marks` is something else (Jev's predicted punctuation). |
| `src/lib/server/speakers.ts` | Candidate discovery by LLM (`identifyCandidates`, OpenRouter plain `fetch`, retry/backoff, default model `nvidia/nemotron-3-ultra-550b-a55b:free`): `parseSchedule`, `validateCandidates`, `stripHonorific`; and the speaker marks: `validateMarks`, `suggestMarks` (turn starts from the description's schedule). The pure conversions (`speakersFromMarks`, `segmentsFromMarks`, `marksFromSpeakers`, `trimmedFlags`, `trimmedSeconds`) live in `src/lib/shared/segment.ts` and are re-exported here. There is no LLM speaker split or name correction any more. |
| `src/lib/server/videometa.ts` | Video title + description via the shared `youtubei.js` client, 10-minute in-memory cache. |
| (old page, deleted) | Markup and styles were `public/index.html` and `public/style.css` at `7b3d65a`; the Svelte pages replace them. |
| `static/sample.json` | Fictional 3-candidate debate in auto-caption style (no punctuation, short cues). |
| `scripts/make-sample.js` | Generates the sample (with its `speakers`, so it needs no API key) and `scripts/sample-truth.json` (true speaker per cue). |

## Data flow and shapes

```
YouTube URL (+ optional reference transcript)
  → POST /api/candidates {url} → candidates[], moderator (title/description only; the user edits them)
  → POST /api/transcript {url, reference?, candidates, moderator, runId?} → cues (audio → cloud ASR → merged with the reference; stores reference.txt and source.confirmed)
  → POST /api/speakers (cues, videoId) → candidates[], marks[] (suggested from the description's schedule), speakers[], segments[]
       (one LLM call: find the candidates from title/description, else the transcript opening; no key or nobody found →
        the step still completes with no candidates and a `warning`)
  → the user edits the marks and candidates → PUT /api/runs/:id/speakers { candidates, marks }
       (server validates, derives speakers/segments, completes the step = resets the analysis unless the turns are unchanged);
       POST /api/runs/:id/speakers/suggest recomputes the suggested marks (the user's own are kept),
       POST /api/runs/:id/speakers/rediscover (the "重新找候選人" button, e.g. after setting the OpenRouter key later) refetches the description, runs discovery again and MERGES: candidates already in the run and the user's own marks are kept, found names are added, suggested marks are recomputed; 409 without a key (read at startup, so restart after editing .env) / while an analysis runs, 403 for the sample, 502 when nothing is found; any failure leaves the run untouched
  → applyCorrections(rawCues, corrections), markTrimmed(cues, segments) → cues   (browser; nothing is deleted)
  → POST /api/runs/:id/analysis → 202, then a server-side background job (src/lib/server/analysis.ts):
       (units v3) sentences come from the punctuation already in the cues (no extra Jev call),
       rebuild sentences from the run's saved files (trimmed cues become speaker 'trimmed' and are not classified),
       classify in batches of 20 (analysis.json saved after every batch, complete:false),
       link every defense to an attack, save complete:true and mark the step done
  → while it runs the browser polls GET /api/runs/:id/progress every 1.5 s (memory only, no file reads); when that says `running: false` it loads GET /api/runs/:id once and renders stats   (it never writes labels)
```

```js
cue       = { start, end, text }                 // seconds
speakers  = ['mod', 'c1', 'c1', 'c2', 'other', ...]  // same length and index as cues; 'mod' = host, 'other' = non-debate content
candidate = { id: 'c3', number: 2 /* or null */, name: '陳美玲', label: '2號 陳美玲', short: '2', color }  // found by the server, never typed
segment   = { state, speaker: 'host'|'candidate_K'|'other', from, to, time:{start,end}, trimmed, reason, note }  // from /api/speakers
cue.trimmed / cue.trimReason                    // set by markTrimmed(); cue.orig keeps the text before a name fix
sentence  = { id: 's12', idx: 12, speaker: 'c1', start, end, text, cue, display? }  // a "unit": one or more cues of one speaker; cue = index of its first cue; display (units v2 with marks) = text with Jev's predicted punctuation, for the screen only
label     = { id, function, functionConfidence, functionProbs, topic, topicConfidence,
              target, targetConfidence, defenseType, defenseConfidence,
              hasEvidence /*0–1*/, isPromise /*0–1*/ }
links     = Map(defenseSentenceId → attackSentenceId)
```

Candidate ids (`c1`, `c2`, …) come from the server in the order the candidates are found (title/description order, else order of introduction); `candidate_K` in a segment is the K-th of them. A candidate's number is optional: without it the badge shows the speaking order.

### Endpoints

- `GET /api/config` → mode, model, thresholds, label maps.
- `POST /api/candidates {url}` → `{candidates, moderator, warning?}` (title/description only; needs the OpenRouter key).
- `POST /api/transcript {url, reference?, candidates, moderator, runId?}` → `{runId, videoId, title, via, cost, cues}`. With `Accept: application/x-ndjson` it streams `{type:'progress'|'result'|'error'}` lines (transcription takes minutes); closing the connection aborts the job.
- Runs: `POST /api/runs {source:{kind,url?,videoId?,title?}}`, `GET /api/runs`, `GET /api/runs/:id`, `PUT /api/runs/:id/transcript {title,cues}` (sample; old paste runs), `PUT /api/runs/:id/speakers` (only for `sample` runs; their ready-made speakers), `POST /api/runs/:id/analysis {mode:'restart'|'continue'}` (202; starts the job; 409 if already running, or if `continue` has nothing to continue / the sentences changed), `POST /api/runs/:id/analysis/cancel` (202; 404 if no job), `GET /api/runs/:id/progress` (`{ running, stage, progress }` from memory only; 400 for a malformed id, `running: false` for an unknown one), `PUT /api/runs/:id/overrides {overrides:[[sentenceId,category]]}` (changes only overrides).
  `/api/transcript` creates a run when no `runId` is sent and streams `{stage:'run',runId}` first; `/api/transcript` and `/api/speakers` record their own step (running/done/failed, cancel = failed "已取消"). The Jev analysis is a background job independent of any HTTP request or browser: closing the tab never stops it; the explicit cancel route does, and the labels saved so far are kept (step `failed`, `analysis.json` has `complete:false`). Starting a step that is already running, or one whose later step is running, is a 409. Statuses: pending | running | done | failed. Run ids must be UUIDs (400 otherwise, 404 unknown).

## Working with Jev

Jev is not an LLM. It never writes text. It returns typed answers with calibrated probabilities.

- Endpoint: `POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer <key>`,
  body `{model, state, questions}`. Response `{model, answers, usage}`.
- Question types: `noul` (yes/no → `noul` probability), `choice` (→ `choice`, `probabilities`,
  `confidence`), `score` (ordered levels → `score`, `confidence`). `choice` and `score` need `criteria`.
- The question **ID is not sent to the model**. Write the full question in `instructions`.
  Refer to state fields with backticks, e.g. `` `sentence` ``.
- All questions in one request are answered in parallel against the same state. Ask everything
  you might need in one call ("speculative fan-out") rather than chaining calls.
- Jev reads instructions literally. Every `choice` needs an exit option (`other`, `none`,
  `not_defense`). Describe situations in criteria, not degrees.
- Limits: about 32k tokens for state + one question, 64k for the whole request; up to 255 choice
  options. That is why each sentence is sent with only `CONTEXT_BEFORE` preceding and `CONTEXT_AFTER` following sentences, and
  linking offers at most `MAX_LINK_CANDIDATES` earlier attacks.
- Jev cannot count, do arithmetic or compare dates. Do that in code.
- Text inside the state can still steer answers. Candidates saying "我不是在攻擊誰" is a known risk.
- Pin the model (`JEV_MODEL`, default `jev-1.14.0`) so runs stay comparable. `JEV_ENDPOINT` can
  point at any API that accepts the same request format.
- Price is $0.042 per million input tokens, output free. A two-hour debate costs well under US$0.10.

To add a new per-sentence attribute: add a question in `buildClassifyQuestions()`, map its answer
in `classify()` in `src/lib/server/jev.ts`, add a mock value in `src/lib/server/mock.ts`, then use it in `app.js`.

## Speakers (`src/lib/server/speakers.ts`, `src/lib/shared/segment.ts`)

One LLM call, through `chat()` (OpenRouter, plain `fetch`): `identifyCandidates({ meta, cues })`. Tier 1 gets
only the title and description; tier 2 (tier 1 found nobody, or there is no description, e.g. pasted text)
also gets the first ~8 minutes of the transcript. `validateCandidates` keeps a name only if (after
`stripHonorific`) it occurs literally in the text that was read, de-duplicates, caps at 12, and keeps a
ballot number only if the text says "N號". It throws a 502 when nobody is found; `POST /api/speakers`
catches that (and any other `SpeakerError`) and completes with no candidates plus a `warning`.

The speakers themselves are the user's **marks**: `[{ cue, speaker, suggested? }]`, sorted, one per cue
at most; `speaker` is `mod`, `other`, `skip` or a candidate id; before the first mark everything is the
host. `speakersFromMarks` gives each cue's speaker (`skip` → `other`), `segmentsFromMarks` the turns
(`state`, `host`/`candidate_K`/`other`, `from`, `to`, `time` from the cues, `trimmed` + reason
"使用者標記略過" for skip). `marksFromSpeakers(speakers, trimmedFlags(segments, n))` converts an older
run saved by the removed LLM split (its `corrections` stay in the file and keep being applied).
`mergeCandidates(existing, found)` (match by name, keep existing, new ids = first unused `c<k>`, cap 12) and `mergeSuggestedMarks({ saved, suggestions, cues })` are shared by `/speakers/suggest` and `/speakers/rediscover`. `suggestMarks({ description, cues, candidates, moderator })` turns the description's schedule lines that
name a candidate (or the moderator) into `suggested: true` marks at the closest cue (within 20 s); it
never uses a time per turn. `speakers.json` for a manual run: `{ manual: true, tier, candidates, moderator,
marks, segments, speakers, corrections, trimmedSeconds, usedMeta, meta: { title, description ≤10,000 chars } }`.

Skipping is a flag, not a deletion: skipped cues stay in `S.cues` (flag `trimmed`), are shown dimmed, and
are excluded from analysis via `analysisSpeakers()`. The candidate names the user confirmed before transcription are reused by `POST /api/speakers` (no second discovery; confirmed but empty means tier 2 only).

## Front-end conventions

- One global state object `S` in `app.js`. Re-render a whole section from state; use event
  delegation on stable containers. Escape all user/model text with `esc()`.
- Every load makes a new run (`S.runId`); the "分析紀錄" list (`S.runs`, `renderRuns`) shows the three step states, `openRun(id)` rebuilds `S` from disk with no model/network call, and the run bar's "從這一步繼續" restarts the first step that is not `done` (transcript for YouTube runs, `runSplit()`, or the analyze handler). Analysis results and manual overrides are saved to the run (overrides debounced 500 ms).
- Speakers are edited by the user: `S.turnMarks` is the source of truth; `applyTurnMarks()` derives `S.speakers`, `S.segments` and `S.cues`. Changing the assignment of a run with an analysis asks first (`#edit-confirm`) and discards the analysis; analysis stays disabled until a candidate has at least one turn (the sample ships with its own candidates and speakers and is not editable).
- Manual category overrides live in `S.overrides` and feed all stats through `eff(id)`.
  Overrides do **not** re-run linking.
- Video seeking uses `postMessage` to the embed iframe (needs `enablejsapi=1`); no YouTube API script.
- Colors are CSS variables in `style.css` with dark-mode values. Category colors: acclaim teal,
  attack red, defense amber, other grey.
- **Political neutrality**: candidate colors are deliberately not Taiwanese party colors
  (no DPP green, KMT blue, TPP white/teal). Keep it that way. Copy must not favor any candidate.
- Copy style: plain Traditional Chinese, sentence-length labels, buttons say what they do
  (「開始轉錄」「開始分析」), errors say what went wrong and what to do.

## Known gaps and untested parts

- The real Jev call path and the YouTube fetch path were written against documentation but were
  **never run** in the original build environment (no network access to those hosts). The first
  real run may surface field-name or caption-format issues. Check the server console.
- Transcription errors degrade classification and nothing is corrected afterwards. Model comparisons and measurements are in `experiment.md`.
- The macOS paths (yt-dlp/ffmpeg download and run) have not been run by the maintainer.
- No persistence: everything lives in browser memory until exported.

## Roadmap the owner has discussed

1. Use a cheap generative LLM to summarize each candidate's platform, the criticisms they
   received, and their responses (grouped by candidate × category). Jev cannot write this.
2. (done) Cloud transcription with punctuation-based sentence units.
3. Comparing the same candidate across multiple debates (from exported JSON).
4. Possibly making it public. If so: publish the classification criteria and a human-checked
   accuracy sample, because political tools get accused of bias.

## Before you finish a change

- `npm test` passes.
- `npm start`, load 範例資料, run 開始分析 in mock mode, and confirm results render with no
  console errors.
- If you changed questions or thresholds, note it in the README and keep `src/lib/server/questions.ts` the
  single source of truth.
