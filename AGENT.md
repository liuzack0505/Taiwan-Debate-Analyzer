# AGENT.md

Guide for coding agents working on this repo. Read this before changing anything.

## What this project is

A local web app that analyzes Taiwanese election platform presentations (政見發表會).
The user pastes a YouTube URL; the app fetches captions, has an LLM split them by speaker (and fix misheard person names), chops them
into sentences, classifies each sentence with **Jev** (TypeSafe AI's decision model), and shows
per-candidate statistics: how much each candidate self-promotes / attacks / defends, who
attacks whom, and which criticisms each candidate answered and how.

The classification scheme is Benoit's Functional Theory of Political Campaign Discourse
(acclaim / attack / defense × policy / character), with defense strategies from Benoit's
image repair theory.

The owner is a Traditional Chinese speaker in Taiwan. **All UI copy is Traditional Chinese
(zh-Hant-TW).** Code comments may be Chinese or English.

## Commands

```bash
npm install
npm start          # http://localhost:3000 (PORT env overrides)
npm test           # node:test: transcript sources, Whisper helpers, speaker identification (stubbed model), segmenting
npm run sample     # regenerate public/sample.json and scripts/sample-truth.json
```

Node 20+. ES modules everywhere (`"type": "module"`). No build step, no bundler, no front-end
framework, no front-end dependencies. Keep it that way unless the owner asks otherwise.

Without `TYPESAFE_API_KEY` (or with `MOCK=1`) the server runs in **mock mode**: a keyword
classifier in `lib/mock.js`. Use it to test UI changes. Its output is deliberately crude and
says nothing about real accuracy.

## File map

| File | Role |
|---|---|
| `server.js` | Express server. Loads `.env` itself (no dotenv), then dynamically imports libs so env vars are set first. Endpoints below. |
| `lib/questions.js` | **Every Jev question, criterion and threshold lives here.** Label maps for the UI also live here and are served via `/api/config`. |
| `lib/analysis.js` | The analysis background job: `buildItems` (sentences from saved files + fingerprint), `startAnalysis(runId,{mode})`, `cancelAnalysis`. `ANALYSIS_BATCH` / `ANALYSIS_BATCH_DELAY_MS` exist for tests. |
| `lib/jev.js` | Jev HTTP client (retries on 429/529 with backoff), concurrency pool, `classify()` and `link()`. Falls back to mock. |
| `lib/mock.js` | Keyword-based fake classifier and bigram-overlap fake linker. |
| `lib/runs.js` | Analysis runs on disk: `data/<uuid>/{run.json,transcript.json,speakers.json,analysis.json}` (`DATA_DIR` overrides). `createRun`, `listRuns`, `getRun`, `setStage` (409 if the step or a later step is running), `setProgress`, `updateStageFile`, `discardStageFile`, `completeStage` (data may be a function of the current file), `recordStage` (wraps a step: running → done+result, or failed incl. abort), `recoverInterrupted` (startup). UUID-only ids, path containment, atomic writes, per-run write queue. Finishing a step resets every later step (state and file). |
| `lib/youtube.js` | Caption fetching: `youtubei.js` first (IOS/ANDROID client lists caption tracks, then download json3), npm `youtube-transcript` as fallback, then Whisper audio transcription as the last resort (`fetchTranscript(input, { onProgress, signal })`). |
| `lib/whisper.js` | Local Whisper (`whisper-cpp-node`, Metal on Apple Silicon): model download/cache, yt-dlp audio → ffmpeg 16 kHz wav, chunked transcription (10 min chunks so abort works), segment normalisation. One job at a time. |
| `lib/ytdlp.js` | Self-managed yt-dlp binary (downloaded to `~/.cache/debate-analyzer/bin/` on first use). Audio only — `youtubei.js` downloads need a PO token. |
| `lib/innertube.js` | Shared lazy `youtubei.js` client. |
| `test/` | `npm test` (node:test). Must stay green. |
| `public/segment.js` | Pure functions shared by browser and Node: speaker detection, turn grouping, `findCueIndex` (time → cue), `applyCorrections` (name fixes on cue text), sentence splitting, pasted transcript parsing, time formatting. |
| `public/app.js` | All front-end state and rendering (template strings + event delegation). Video↔transcript sync lives here: YouTube IFrame Player API, 250 ms poll of `getCurrentTime()` → `findCueIndex` → `.line.current`, follow mode that pauses on user wheel/touch/scrollbar drag. Clicking a sentence only seeks; there is no manual speaker editing. Speaker split flow: `runSplit()` → `POST /api/speakers` (NDJSON) → `S.speakers` + `S.corrections`, `S.cues` always recomputed from `S.rawCues`. |
| `lib/speakers.js` | LLM candidate discovery (`identifyCandidates`) and speaker split (`identify`, whole transcript in ONE call — no windowing) via OpenRouter (plain `fetch`): prompts, `parseSchedule` (description timestamps), `validateCandidates`, `validateSegments`/`buildSegments`/`segmentsToSpeakers`, `filterCorrections`, retry/backoff. Default model `nvidia/nemotron-3-ultra-550b-a55b:free`. |
| `lib/videometa.js` | Video title + description via the shared `youtubei.js` client, 10-minute in-memory cache. |
| `scripts/spike-speakers.mjs` | Live check against OpenRouter: `node --env-file=.env scripts/spike-speakers.mjs "" sample` (or a YouTube id). |
| `public/index.html`, `public/style.css` | Markup and styles. Light/dark via CSS variables. |
| `public/sample.json` | Fictional 3-candidate debate in auto-caption style (no punctuation, short cues). |
| `scripts/make-sample.js` | Generates the sample (with its `speakers`, so it needs no API key) and `scripts/sample-truth.json` (true speaker per cue). |

## Data flow and shapes

```
YouTube URL
  → POST /api/transcript → cues
  → POST /api/speakers (cues, videoId) → candidates[], segments[], speakers[], corrections[]
       (LLM call 1: find the candidates from title/description, else the transcript opening;
        LLM call 2: split segments + suggest trims + fix candidate names, title/description/schedule as hints)
  → applyCorrections(rawCues, corrections), markTrimmed(cues, segments) → cues   (browser; nothing is deleted)
  → POST /api/runs/:id/analysis → 202, then a server-side background job (lib/analysis.js):
       rebuild sentences from the run's saved files (trimmed cues become speaker 'trimmed' and are not classified),
       classify in batches of 20 (analysis.json saved after every batch, complete:false),
       link every defense to an attack, save complete:true and mark the step done
  → the browser polls GET /api/runs/:id every 1.5 s and renders stats   (it never writes labels)
```

```js
cue       = { start, end, text }                 // seconds
speakers  = ['mod', 'c1', 'c1', 'c2', 'other', ...]  // same length and index as cues; 'mod' = host, 'other' = non-debate content
candidate = { id: 'c3', number: 2 /* or null */, name: '陳美玲', label: '2號 陳美玲', short: '2', color }  // found by the server, never typed
segment   = { state, speaker: 'host'|'candidate_K'|'other', from, to, time:{start,end}, trimmed, reason, note }  // from /api/speakers
cue.trimmed / cue.trimReason                    // set by markTrimmed(); cue.orig keeps the text before a name fix
sentence  = { id: 's12', idx: 12, speaker: 'c1', start, end, text, cue }
label     = { id, function, functionConfidence, functionProbs, topic, topicConfidence,
              target, targetConfidence, defenseType, defenseConfidence,
              hasEvidence /*0–1*/, isPromise /*0–1*/ }
links     = Map(defenseSentenceId → attackSentenceId)
```

Candidate ids (`c1`, `c2`, …) come from the server in the order the candidates are found (title/description order, else order of introduction); `candidate_K` in a segment is the K-th of them. A candidate's number is optional: without it the badge shows the speaking order.

### Endpoints

- `GET /api/config` → mode, model, thresholds, label maps.
- `POST /api/transcript {url}` → `{videoId, title, lang, auto, via, cues}`. With `Accept: application/x-ndjson` it streams `{type:'progress'|'result'|'error'}` lines (needed for Whisper, which takes minutes); closing the connection aborts the job.
- Runs: `POST /api/runs {source:{kind,url?,videoId?,title?}}`, `GET /api/runs`, `GET /api/runs/:id`, `PUT /api/runs/:id/transcript {title,cues}` (paste/sample), `PUT /api/runs/:id/speakers` (only for `sample` runs; their ready-made speakers), `POST /api/runs/:id/analysis {mode:'restart'|'continue'}` (202; starts the job; 409 if already running, or if `continue` has nothing to continue / the sentences changed), `POST /api/runs/:id/analysis/cancel` (202; 404 if no job), `PUT /api/runs/:id/overrides {overrides:[[sentenceId,category]]}` (changes only overrides).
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
  options. That is why each sentence is sent with only `CONTEXT_BEFORE` preceding sentences, and
  linking offers at most `MAX_LINK_CANDIDATES` earlier attacks.
- Jev cannot count, do arithmetic or compare dates. Do that in code.
- Text inside the state can still steer answers. Candidates saying "我不是在攻擊誰" is a known risk.
- Pin the model (`JEV_MODEL`, default `jev-1.14.0`) so runs stay comparable. `JEV_ENDPOINT` can
  point at any API that accepts the same request format.
- Price is $0.042 per million input tokens, output free. A two-hour debate costs well under US$0.10.

To add a new per-sentence attribute: add a question in `buildClassifyQuestions()`, map its answer
in `classify()` in `lib/jev.js`, add a mock value in `lib/mock.js`, then use it in `app.js`.

## Speaker identification (`lib/speakers.js`)

Two LLM calls, both through `chat()` (OpenRouter, plain `fetch`).

1. `identifyCandidates({ meta, cues })`: tier 1 gets only the title and description; tier 2 (tier 1
   found nobody, or there is no description, e.g. pasted text) also gets the first ~8 minutes of the
   transcript. `validateCandidates` keeps a name only if (after `stripHonorific`) it occurs literally
   in the text that was read, de-duplicates, caps at 12, and keeps a ballot number only if the text
   says "N號". Nobody found → 502 "找不到候選人".
2. `identify({ cues, candidates, moderator, meta })`: the whole transcript (`index|mm:ss|text`), the
   candidates as `candidate_K: name`, the host, the title, the description (untrusted) and the parsed
   schedule (`2:35 侯友宜先生`). The model returns
   `{"segments":[{speaker, from, to, trimmed, reason, note}], "corrections":[{from, to}]}` — cue
   indices only; the server numbers the segments (`state`) and takes `time` from the cues.
   `validateSegments` requires a contiguous, non-overlapping cover of every cue, known speakers
   (`host`/`other`/`candidate_K`) and a `reason` for every `trimmed: true` (retried twice, then the whole
   split fails; nothing partial is applied). `filterCorrections` keeps a correction only if `from`
   occurs in the transcript, `to` is a candidate name, the lengths differ by at most 2, and `from`
   shares a character with `to` and resembles it more than any other candidate.

Trimming is a suggestion: nothing is deleted. Trimmed cues stay in `S.cues` (flag `trimmed`), are
shown dimmed, and are excluded from analysis via `analysisSpeakers()`. Free-tier model: speed varies
from about a minute to twenty minutes and it sometimes returns empty replies or 404; 429/5xx are
retried with backoff. For YouTube videos without captions, `/api/transcript` also runs tier-1
discovery first and passes the names to Whisper (`buildWhisperPrompt`).

## Front-end conventions

- One global state object `S` in `app.js`. Re-render a whole section from state; use event
  delegation on stable containers. Escape all user/model text with `esc()`.
- Every load makes a new run (`S.runId`); the "分析紀錄" list (`S.runs`, `renderRuns`) shows the three step states, `openRun(id)` rebuilds `S` from disk with no model/network call, and the run bar's "從這一步繼續" restarts the first step that is not `done` (transcript for YouTube runs, `runSplit()`, or the analyze handler). Analysis results and manual overrides are saved to the run (overrides debounced 500 ms).
- There is no candidate editor and no manual speaker editing: `runSplit()` fills `S.candidates`, `S.segments`, `S.speakers`, `S.corrections` and the trimmed flags, and re-splitting resets the analysis. Analysis stays disabled until a split has succeeded (the sample ships with its own candidates and speakers).
- Manual category overrides live in `S.overrides` and feed all stats through `eff(id)`.
  Overrides do **not** re-run linking.
- Video seeking uses `postMessage` to the embed iframe (needs `enablejsapi=1`); no YouTube API script.
- Colors are CSS variables in `style.css` with dark-mode values. Category colors: acclaim teal,
  attack red, defense amber, other grey.
- **Political neutrality**: candidate colors are deliberately not Taiwanese party colors
  (no DPP green, KMT blue, TPP white/teal). Keep it that way. Copy must not favor any candidate.
- Copy style: plain Traditional Chinese, sentence-length labels, buttons say what they do
  (「取得逐字稿」「開始分析」), errors say what went wrong and what to do.

## Known gaps and untested parts

- The real Jev call path and the YouTube fetch path were written against documentation but were
  **never run** in the original build environment (no network access to those hosts). The first
  real run may surface field-name or caption-format issues. Check the server console.
- `youtube-transcript` returns ms or seconds depending on caption format; `viaNpm` guesses by
  the median duration.
- Auto-caption errors degrade classification; only person names are corrected (by the LLM, backed by title/description).
- Sentence splitting on unpunctuated captions uses pause (>0.9 s) and length (70 soft, 100 hard).
  Untuned on real debates.
- No persistence: everything lives in browser memory until exported.

## Roadmap the owner has discussed

1. Use a cheap generative LLM to summarize each candidate's platform, the criticisms they
   received, and their responses (grouped by candidate × category). Jev cannot write this.
2. Whisper transcription for videos without captions.
3. Comparing the same candidate across multiple debates (from exported JSON).
4. Possibly making it public. If so: publish the classification criteria and a human-checked
   accuracy sample, because political tools get accused of bias.

## Before you finish a change

- `npm test` passes.
- `npm start`, load 範例資料, run 開始分析 in mock mode, and confirm results render with no
  console errors.
- If you changed questions or thresholds, note it in the README and keep `lib/questions.js` the
  single source of truth.
