# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- `server.js` (≈400 lines, Express 5) has 15 routes. Three of them (`/api/candidates`, `/api/transcript`, `/api/speakers`) are "streamed": JSON by default, NDJSON (`{type:'progress'|'result'|'error'}`) when the request has `Accept: application/x-ndjson`; `res.on('close')` aborts an `AbortController` that is passed to the work. Body limit is `express.json({ limit: '8mb' })`. At startup it loads `.env` itself, then `recoverInterrupted()`, then listens.
- `lib/` (≈1,900 lines) holds the logic and is covered by ≈17 unit test files. Module-level state: `runs.js` `locks` (per-run write queue) and `live` (progress), `analysis.js` `jobs` (running analyses), `videometa.js` `cache`.
- `public/segment.js` is imported by both the page and `lib/` (same functions build sentences on both sides so ids and the fingerprint match).
- `public/app.js` (≈1,500 lines) keeps everything in one object `S` (≈30 fields) and re-renders sections with template strings and event delegation. Delicate parts: the YouTube IFrame player sync (250 ms poll, follow mode), the turn-point menu and drag and drop, debounced saves, NDJSON progress, progress polling. Today closing the page aborts a transcription (and the candidate search) through `res.on('close')`; the owner wants the opposite (D4).
- 5 test files spawn `server.js` and talk HTTP to it (`runs-server`, `speakers-marks`, `speakers-rediscover`, `speakers-server`, `transcript-server`); some use test hooks (`DEBATE_TEST_AUDIO`, `DEBATE_TEST_META`, `OPENROUTER_AUDIO_ENDPOINT`, `CLOUD_ASR_RETRY_MS`, `ANALYSIS_BATCH*`, `MOCK`).
- `scripts/` imports `lib/` (`make-sample.js`, `repro-run-write-contention.mjs`, `spike-*.mjs`).

## Goals / Non-Goals

**Goals:**
- Same behaviour for users, except: the run address, and transcription that keeps running when the page closes (with an explicit cancel). The API changes only where D4 says.
- Result components that can render from data alone in a read-only mode, and a run loader that does not depend on the request, so the later static-site change can reuse both.
- Every phase leaves a working app and green tests.

**Non-Goals:**
- Publishing, `adapter-static`, GitHub Pages (second change).
- Visual redesign, new UI features beyond the run address, server-side rendering of the editing tools.
- Changing the `data/` format, the Jev questions or thresholds, or any algorithm.

## Decisions

### D1. SvelteKit with `adapter-node`, Svelte 5 runes, TypeScript strict
One process serves pages and API. Runes (`$state`, `$derived`, `$effect`) replace the global `S`. Alternatives: Express + SvelteKit handler (two routing systems, two dev processes) and Next.js (serverless model fits long jobs and child processes badly) were rejected in discussion with the owner.

### D2. Layout
```
src/
  hooks.server.ts            init: load settings, recoverInterrupted(); handle: nothing else
  lib/server/                lib/*.js → *.ts, same module boundaries (runs, analysis, source, cloud-asr, cues, align, jev, mock, questions, speakers, videometa, innertube, ytdlp, youtube)
  lib/server/http.ts         JSON/error → status mapping (RunError, SpeakerError, CloudAsrError, 400s)
  lib/server/transcription.ts  transcription job (D4)
  lib/shared/segment.ts      from public/segment.js (no Node APIs)
  lib/shared/types.ts        Cue, Candidate, Mark, Segment, Sentence, Label, Run, StageState …
  lib/components/            Svelte components (D6)
  lib/state/                 run state classes with runes (D7)
  routes/+page.svelte        start page: source form, run list
  routes/runs/[id]/+page.ts  load(): fetch /api/runs/<id>
  routes/runs/[id]/+page.svelte
  routes/api/**/+server.ts   one file per current route
static/sample.json           from public/sample.json
```
Module names stay the same so the unit tests move with little change and `git log --follow` stays useful.

### D3. API routes keep their contracts, except the job changes in D4
Each Express route becomes a `+server.ts` with the same method and path (`/api/runs/[id]/speakers/suggest/+server.ts`, …). A small `json()`/error helper reproduces the exact status codes and `{ error }` bodies. Contract tests (the ported HTTP tests) are the guard: they run unchanged in intent against the new server, apart from the transcription routes changed in D4.

### D4. Server work is independent of the page
Principle (owner's rule): the page only sends commands and reads state; no server work is tied to a connection.
- **Transcription is a job**, built like the analysis job in `analysis.ts`: a new `transcription.ts` keeps `jobs` on the global state (D5), `startTranscription(runId | new, body)` validates the URL, creates the run, marks the step running, starts the work and returns `{ runId }`; `POST /api/transcript` answers `202 { runId }`. The work reports phases (`ytdlp`, `audio`, `chunks`, `align`) through `setProgress` (memory only), so `GET /api/runs/<id>/progress` covers it (`stage: 'transcript'`). `POST /api/runs/<id>/transcript/cancel` aborts its `AbortController`; the cloud ASR loop already checks the signal before each chunk. A second start while running is 409 (existing `setStage` rule).
- **Short calls stay request/response**: `/api/candidates` and `/api/speakers` answer plain JSON. Their work gets no connection signal, so a closed page does not stop them; the speaker step result is saved to the run as before, and the page ignores answers for a load it has left (a load counter in the page state).
- **No NDJSON** from the start: the old page is deleted in the scaffold task, so nothing needs the old formats while the server is ported.
- Tests: closing the client during transcription leaves the job running to done; the cancel route stops further chunk requests and records "已取消"; progress shows chunk counts; a server restart marks a running transcription interrupted (existing rule).

### D5. Process state on `globalThis`
`locks`, `live`, the analysis and transcription `jobs` and the video meta cache move into one object stored at `globalThis.__debateState` (created once). In dev, Vite may re-evaluate server modules after an edit; the new module instances reuse the same maps, so a running job, its progress and the write queue survive. `recoverInterrupted()` runs in the `init` hook and is guarded by a flag on the same object, so it runs once per process, not per reload. Alternative (a separate worker process for jobs) is more robust but much larger; not needed for a local single-user app.

### D6. Components and read-only mode
Main components: `SourceForm` (URL, reference, find candidates, `CandidateEditor`, progress), `RunList`, `RunBar`, `Player` (IFrame API, owns playback time), `Transcript` (lines, current line, follow mode, turn banners; editing props), `TurnMenu`, `CandidateChips`, `SpeakerEditor`, `AnalysisPanel` (start/cancel/continue, progress), `Stats`, `SentenceList` (filters, overrides), `ExportButtons`. Result components take data as props and an `editable` flag; with `editable=false` they render no menu, no drag handles, no override selects and make no API calls. The player sync and drag-and-drop logic are moved as they are into `Player`/`Transcript` (same timings, same `turnPointRange` rules from `segment.ts`), not redesigned.

### D7. State
A `RunState` class with rune fields (transcript cues, raw cues, candidates, turn marks, derived speakers/segments/sentences, labels, overrides, links, stage states) replaces `S`. Derived values use `$derived` instead of manual `applyTurnMarks()` calls; saves stay debounced as now (speakers, overrides 500 ms) with `flushSave` before reruns. Page `load` returns plain data (`GET /api/runs/<id>` result); the page builds a `RunState` from it. The same load function can later run at build time against published files.

### D8. Run address
Opening a run uses `goto('/runs/<id>')`; a new run moves to its address as soon as `POST /api/transcript` answers `202 { runId }`; the run page then polls the progress. The start page `/` shows the source form and the run list; `/runs/<id>` shows the run (with the run list). Unknown or bad ids render a "找不到這筆分析" message (load returns `error(404)`/`error(400)`).

### D9. Settings and `.env`
Server code reads `process.env` (via `$env/dynamic/private` where convenient). `.env` is loaded by Vite in dev; for the built app `npm start` runs `node --env-file-if-exists=.env build` (SvelteKit 3 itself needs Node 22.17 or later); `scripts/start.mjs` checks for the build, loads `.env` with `process.loadEnvFile` (existing environment values win) and starts it. The `engines` field becomes `>=22.17`; the maintainer runs Node 24. `BODY_SIZE_LIMIT=8M` is set in the start script (and in dev via the Vite config) to keep today's 8 MB.

### D10. Tests
- Runner: `node --test` with TypeScript through Node's type stripping (Node ≥ 22.6 with `--experimental-strip-types`, default in 23.6+) — or Vitest if strip-types is not enough (Svelte/`$lib` imports). Decision rule: unit tests for `lib/server` and `lib/shared` stay on `node --test` if they import only plain TS; anything that needs `$lib` aliases or `.svelte` uses Vitest. One runner is preferred; choose at the start of task 1 and record it in AGENT.md.
- HTTP tests start the built app (`node build` with `PORT`, `DATA_DIR`, test hooks) once per file, instead of `server.js`.
- Playwright covers: sample flow to results; source form with a fake OpenRouter (find candidates → edit → transcribe → transcript shown); turn point place/move/remove; open `/runs/<id>` directly and via the list; old run kinds (paste, units v1/v2) open; read-only render of the result components.
- `svelte-check` runs in `npm run check` and must pass.

### D11. Phases
1. Server: scaffold SvelteKit and delete the old page, move `lib` to TS, port routes with the transcription job (D4), hooks, settings, HTTP tests. There is no page during this phase (the owner does not need the app then); the HTTP tests guard the server.
2. Pages: source form and run list; `/runs/<id>`; transcript, player and speaker editing; analysis, stats, sentence list, overrides, export; read-only mode; old runs; compare with the old app. The old page's code is the porting reference, read from git (`7b3d65a`).
3. Playwright tests, docs, cleanup of `scripts/`.

## Risks / Trade-offs

- [Vite re-evaluating server modules in dev splits state] → D5 `globalThis` state; a test runs an analysis while touching a server file in dev mode (manual check documented if automation is flaky).
- [A transcription keeps spending after the user loses interest] → the run page always shows a cancel button while it runs, and the run list shows it as running; the cost is about US$0.10 per audio hour.
- [Behaviour drift while rewriting 1,500 lines of UI] → port logic as is, component by component; Playwright flows plus the existing `segment` tests; compare with the old app (commit `7b3d65a` in a separate worktree) on the same data before finishing.
- [TypeScript conversion changes unit tests] → convert mechanically (types only, no logic changes); test assertions are not loosened.
- [Build step slows the loop] → `npm run dev` for work; `npm start` only for real use.
- [Node version: strip-types / `--env-file-if-exists` need newer Node than 20] → raise `engines` to the version actually needed and say so in the README; the maintainer runs Node 24.
- [Larger dependency tree] → dev dependencies only except `@sveltejs/kit` runtime output; `express` removed.

## Migration Plan

- Work on a branch; each phase is one or more commits with green tests.
- The `data/` folder and `.env` are reused as they are; no data migration.
- Rollback: the last commit before the change still runs the old app on the same `data/`.

## Open Questions

- Test runner: `node --test` with type stripping vs. Vitest (decided at the start of the work by the rule in D10; does not change specs or tasks).
