## Why

An analysis is three slow steps (fetch the transcript, which may involve a Whisper run; the LLM speaker split with name correction, which can take many minutes; the Jev classification) and everything lives in browser memory. A reload, a crash or a failed step throws away work that took 20+ minutes, results cannot be compared across runs, and there is no way to see where a run is. Recording each run on disk makes every step resumable and inspectable.

## What Changes

- Every analysis becomes a **run** with a UUID, stored in its own folder `data/<uuid>/` in the project directory.
- Each of the three steps writes its result to that folder as soon as it finishes: `transcript.json` (fetched cues and source info), `speakers.json` (speaker labels, name corrections, model, candidates used), `analysis.json` (Jev labels, links, overrides, token/model meta). `run.json` holds the run's source, candidates and a state per step: `pending`, `running`, `done` or `failed` (with error text and timestamps).
- The server owns the files: the transcript and speakers endpoints take the run id and record their own progress and result; the browser uploads the finished Jev analysis (it orchestrates classification) and step state changes.
- The UI gets a **run list** showing every run (source/title, time) with its three step states, plus live state for the run in progress. Clicking a run loads its saved results from disk; a run whose step failed or never started can **continue from that step** without redoing earlier steps.
- All sources are recorded: YouTube, pasted transcripts and the built-in sample (for the latter two the transcript step is recorded as done immediately).
- Re-splitting speakers overwrites the speakers step of the same run and resets its analysis step; re-analyzing overwrites the analysis step. A new URL/paste/sample load always starts a new run.
- On server start, any step left `running` by a crash is marked `failed` (interrupted).
- `data/` is added to `.gitignore` (it holds transcripts and analysis output).
- Out of scope: deleting or renaming runs from the UI, exporting runs, multi-user access, live updates between browser tabs (the list refreshes on load and after each step).

## Capabilities

### New Capabilities
- `analysis-runs`: Recording each analysis as a UUID-named run on the local filesystem with per-step results and states, listing runs, and reopening or resuming them.

### Modified Capabilities
<!-- none: no existing spec covers run recording -->

## Impact

- Code: new `lib/runs.js` (storage, validation, state machine), new routes in `server.js` (`/api/runs...`, run id on `/api/transcript` and `/api/speakers`), `public/app.js` (run list, state display, reopen/resume, uploading analysis), `public/index.html`/`style.css` (run list and state chips), `.gitignore`, README/AGENT.md.
- Dependencies: none (`node:crypto` `randomUUID`, `node:fs/promises`).
- Disk: transcripts and analysis for each run stay in `data/` (a 95-minute debate is a few MB).
- Sequencing: touches the same client flow as the in-progress `auto-speaker-identification` change; apply it after that change is finished and archived.
