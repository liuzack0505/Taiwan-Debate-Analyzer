# Design

## Context

The flow today (see AGENT.md "Data flow"): the browser calls `POST /api/transcript` (NDJSON progress), then `POST /api/speakers` (NDJSON, minutes with the free model), then orchestrates Jev itself with many `POST /api/classify` / `/api/link` batches, computes sentences/stats locally (`buildSentences`, `S.labels`, `S.links`, `S.overrides`) and renders. Nothing is persisted; `S` lives in the page. `server.js` already has a `streamed()` helper and reads `.env`. The corrected cues are always derived from the raw cues plus `corrections` (`applyCorrections`), and sentences are derived deterministically from cues plus speakers, so the saved results can be small. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Every step result durable as soon as it exists; resumable runs; a visible state per step.
- Simple, human-inspectable files (JSON) and no new dependencies.

**Non-Goals:**
- No database, no delete/rename/export UI, no multi-user concurrency, no server push to other tabs.
- No change to how classification is orchestrated (it stays in the browser).

## Decisions

1. **Layout** (`DATA_DIR` env overrides the default `./data`, mainly for tests). `run.json.candidates` starts empty and is filled in when the speaker step identifies the candidates (they are no longer entered by the user; see `auto-speaker-identification`):
   ```
   data/<uuid>/run.json         { id, createdAt, updatedAt, source, candidates, stages }
   data/<uuid>/transcript.json  { videoId, title, lang, auto, via, cues }          (raw cues)
   data/<uuid>/speakers.json    { model, candidates, moderator, segments[], speakers[], corrections[], usedMeta, meta:{title,description} }
   data/<uuid>/analysis.json    { candidates, labels:[[id,label]], links:[[id,attackId]], overrides:[[id,fn]], meta }
   ```
   `run.json.source` is `{ kind: 'youtube'|'paste'|'sample', url?, videoId?, title? }`; `stages` is `{ transcript, speakers, analysis }`, each `{ status: pending|running|done|failed, startedAt?, finishedAt?, error? }`. Corrected cues and sentences are recomputed on load (`applyCorrections`, `buildSentences`), not stored, so there is a single source of truth. Alternative: one big `run.json` (rewritten wholesale on every update, harder to diff or inspect, larger writes); a database (overkill).
2. **Ids and safety.** Ids come from `crypto.randomUUID()` on the server. Every route validates `^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$` before touching the filesystem and resolves the path with `path.join(DATA_DIR, id)`, asserting it stays inside `DATA_DIR`. Listing ignores entries that are not valid ids.
3. **Atomic, serialized writes.** Each file is written to `<name>.tmp` then `rename`d. Writes for a run go through a per-run promise chain so state updates and stage results cannot interleave. Corrupt or unreadable runs are skipped (and reported as `unreadable` in the list so the UI can show them dimmed).
4. **`lib/runs.js` API** (pure fs, no express): `createRun({source, candidates = []})`, `listRuns()`, `getRun(id)` (run + whichever stage files exist), `setStage(id, stage, patch)` (applies the state machine: moving a stage to `done` resets every later stage to `pending` and deletes their files), `saveStageResult(id, stage, data)`, `recoverInterrupted()` (called at startup).
5. **Who writes what.**
   - `POST /api/runs { source, candidates? }` creates a run and returns it (used for paste/sample and for YouTube before the fetch).
   - `POST /api/transcript { url, runId }` records `running`, then saves `transcript.json` and `done`, or `failed` with the error. For pasted/sample sources `PUT /api/runs/:id/transcript` (validated cues) saves the transcript and marks it done immediately.
   - `POST /api/speakers { runId, ... }` records the speakers stage the same way and resets the analysis stage.
   - `PUT /api/runs/:id/speakers` exists only for `sample` runs (the built-in sample has ready-made candidates and speakers and never calls the model); any other source gets 403.
   - The analysis stage: the browser calls `PATCH /api/runs/:id/stages/analysis { status: 'running' }` when it starts, `PATCH ... { status: 'failed', error }` on failure, and `PUT /api/runs/:id/analysis` with the finished result. Overrides edited later are saved with a debounced `PUT` of the same endpoint.
   - `GET /api/runs` (summaries: id, createdAt, source/title, stage states) and `GET /api/runs/:id` (full saved data).
   Server-side recording (rather than the browser telling the server) for the first two steps means a closed tab still leaves a correct state; the transcript step in particular keeps running on the server after the tab closes and its result is saved.
6. **Cancellation semantics.** A client disconnect aborts the in-flight fetch/split (existing behavior); the step is then recorded `failed` with "已取消" so the run is resumable.
7. **Interrupted steps.** `recoverInterrupted()` runs at startup: any `running` stage becomes `failed` with "伺服器重新啟動，這一步被中斷".
8. **UI.**
   - A "分析紀錄" section at the top of the page lists runs, newest first. Each row: title (or source kind), time, and three chips (抓字幕 / 切分講者 / 分類) in states pending (gray), running (animated), done (green), failed (red, tooltip with the error). The open run is highlighted.
   - Clicking a row calls `GET /api/runs/:id` and rebuilds `S` (raw cues, corrections → cues, speakers, candidates, analysis labels/links/overrides) with no model or network call; the player is created for YouTube runs.
   - If the open run's next stage is `pending`/`failed`, a "從這一步繼續" button runs that stage (speakers via `runSplit`, analysis via the analyze handler) against the saved data; earlier stages are not repeated.
   - `S.runId` is set on every load; the step headings and the existing status lines update the chips live from client-side events (the client mirrors the transitions it caused), and the list refreshes from the server on load, after each step and via a refresh button.
9. **Existing flows are adapted, not rewritten:** `#load` creates the run first (YouTube: server creates it inside `/api/transcript` when no `runId` is sent and streams the new id in a first progress event `{stage:'run', runId}` so the id is known even if the fetch later fails), `runSplit` and the analyze handler pass `runId`.
10. **`.gitignore`** gains `data/`.

## Risks / Trade-offs

- [Two sources of state (server files and the page) drifting] → the server is authoritative for stage status; the client re-reads the run after each stage ends.
- [Concurrent runs in two tabs on the same machine] → per-run serialization plus per-file atomic writes; the list shows whatever is on disk. Different runs never share files.
- [Large `analysis.json` writes while editing overrides] → debounce overrides (about 500 ms); the file is small (labels per sentence).
- [Sensitive text stored on disk] → local only, `data/` git-ignored, noted in the README.
- [Schema changes later] → `run.json` carries `version: 1`; unknown versions are listed as unreadable rather than crashing.
- [Existing in-progress change touches the same client code] → apply after `auto-speaker-identification` is done.

## Migration Plan

Additive. No existing data. Rollback: remove the routes and UI; `data/` can be deleted by hand.

## Open Questions

- Whether to offer deleting old runs later; deferred (out of scope here).

## End-to-end result (task 5.1)

Target debate typed into the page: the run appeared at once with "抓字幕: running" (Whisper, 1,934 cues with the name hint), then the speaker split finished by itself and the list showed it done, then "分類" showed running ("分類中 40 / 702 句") and finished (702 sentences, about 960k Jev tokens). `data/<uuid>/` held `run.json`, `transcript.json` (183 KB), `speakers.json` (23 KB, 19 segments, 9 corrections) and `analysis.json` (304 KB, 702 labels, 7 reply links); git showed nothing under `data/`. After a full browser reload, clicking the run restored the page with the same results (identical fingerprint of the results page: 52,931 characters, 705 rows, 130 quotes) using a single `GET /api/runs/<id>` and no model call, with the video player recreated. A re-split was then started and the server killed with SIGKILL while it ran: on restart the step was `failed` with the interruption message and the startup log said so; after a reload the list showed the failed chip, "從這一步繼續" made one `POST /api/speakers` (no transcript fetch), the step finished, and the analysis step went back to `pending` because the speakers had changed.

