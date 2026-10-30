# Tasks

The old page (`public/index.html`, `public/app.js`, `public/style.css`) is deleted in task 1.1. Page tasks port its logic from git: `git show 7b3d65a:public/app.js` (the last commit before this change). Between task 1.1 and task 3.2 there is no page; the HTTP tests guard the server.

## 1. Scaffold

- [x] 1.1 Add SvelteKit (Svelte 5, TypeScript strict, `adapter-node`), `vite.config.ts`, `svelte.config.js`, `tsconfig.json`; choose the test runner by the rule in design D10 and record it in AGENT.md; set `engines` to `>=22.17` (SvelteKit 3 needs it); scripts `dev`, `build`, `start` (start script refuses without a build), `check`, `test`. Delete `public/index.html`, `public/app.js`, `public/style.css`; move `public/sample.json` to `static/`; add a placeholder `/` page. Verify: `npm run build && npm start` serves the placeholder on port 3000; `npm start` without a build prints the "run npm run build" message; `npm run check` passes.

## 2. Server in SvelteKit

- [x] 2.1 Move `public/segment.js` to `src/lib/shared/segment.ts` and add `src/lib/shared/types.ts` (Cue, Candidate, Mark, Segment, Sentence, Label, Run, stage states). Verify: segment tests ported to TS pass with no assertion removed or loosened; `npm run check` passes.
- [x] 2.2 Move `lib/*.js` to `src/lib/server/*.ts` with types only (no logic changes); move module-level state (`locks`, `live`, analysis `jobs`, video meta cache) into one `globalThis` state object (design D5). Verify: all `lib` unit tests, ported to TS, pass with no assertion removed or loosened.
- [x] 2.3 Add `hooks.server.ts`: `init` runs `recoverInterrupted()` once per process (guarded on the global state); settings from env/`.env` in dev and after build (`--env-file-if-exists`); `BODY_SIZE_LIMIT=8M`. Verify: tests for "Settings come from the .env file" (keys in `.env` → not mock mode; no key → mock mode) and an 8 MB body to `/api/speakers` is accepted.
- [x] 2.4 Port the run routes (`/api/config`, `/api/runs`, `/api/runs/[id]`, `/progress`, `/transcript`, `/speakers`, `/speakers/suggest`, `/speakers/rediscover`, `/analysis`, `/analysis/cancel`, `/overrides`) to `+server.ts` with identical status codes and bodies. Verify: `runs-server`, `speakers-marks`, `speakers-rediscover` HTTP tests ported to start the built app pass unchanged in intent.
- [x] 2.5 Transcription job and plain JSON routes (design D4): `transcription.ts` with jobs on the global state, `POST /api/transcript` → `202 { runId }`, progress through `/api/runs/<id>/progress`, `POST /api/runs/<id>/transcript/cancel`; `/api/candidates` and `/api/speakers` answer plain JSON with no connection signal; no NDJSON. Verify: `transcript-server` and `speakers-server` tests ported to the new contract; HTTP tests for the new analysis-runs requirements (start answers at once, 409 when running, client closed → step still done, progress counts, cancel → no further chunk and "已取消", restart after cancel), the modified audio-transcription failure scenarios (step failed with the message) and the app-runtime "Server work does not depend on the page" scenarios.
- [x] 2.6 Development reload keeps jobs (design D5). Verify: a test (or documented manual check if automation is flaky) runs an analysis and a transcription (fake audio endpoint) in `npm run dev`, touches a server file, and both finish, progress stays visible, and neither step is marked interrupted.
- [x] 2.7 Remove `server.js`, `lib/`, `lib/devreload.js` and `express`; point `scripts/make-sample.js` and `scripts/repro-run-write-contention.mjs` at the new modules (run them with type stripping) and delete the `spike-*.mjs` scripts. Verify: `npm test` green; `npm run sample` regenerates an identical `static/sample.json`; no file references `server.js`, `lib/` or `public/`.

## 3. Pages

- [ ] 3.1 Add `RunState` (design D7), the `/` page with `SourceForm`, `CandidateEditor`, progress text and `RunList`/`RunBar`, keeping every Traditional Chinese text and the CSS (from `7b3d65a:public/style.css`); the page ignores answers for a load it has left. Verify: Playwright (fake OpenRouter + `DEBATE_TEST_AUDIO`): find candidates → edit → start transcription → transcript shown; reload during transcription shows the progress again and then the transcript; cancel button stops it; empty URL shows the error; sample loads; starting another load during the candidate search does not show the first result.
- [ ] 3.2 Add `/runs/[id]` (load via `/api/runs/<id>`, 404/400 message), `goto` on opening a run and as soon as a new transcription answers with its run id (design D8). Verify: Playwright scenarios of the modified "Reopen and resume" requirement: open from list changes the address, load the address directly, reload keeps the run, back button, unknown and malformed ids.
- [ ] 3.3 Add `Player` and `Transcript` with video sync and follow mode, ported as is from `7b3d65a:public/app.js` (design D6). Verify: Playwright with a stubbed IFrame API: current line follows time, click seeks, manual scroll pauses following and "跟隨播放" resumes; a source without video shows no player.
- [ ] 3.4 Add speaker editing: `TurnMenu`, turn banners (remove, first speaker), drag to move, `CandidateChips`/`SpeakerEditor`, suggestions, skip, "重新找候選人", confirm before discarding an analysis; debounced saves with flush. Verify: Playwright: place, change, move (only within neighbours), remove turn points; skipped lines dimmed; reload shows the saved marks; editing a run with an analysis asks first.
- [ ] 3.5 Add `AnalysisPanel`, `Stats`, `SentenceList` (filters, low-confidence view, overrides), `ExportButtons`. Verify: Playwright in mock mode: start, live progress, cancel, continue, restart, finished stats render; an override updates stats and survives reload; exports download.
- [ ] 3.6 Read-only mode for the result components (design D6). Verify: a component test renders `Transcript`, `Stats` and `SentenceList` with `editable=false` from saved run data and finds no edit controls and no API calls.
- [ ] 3.7 Old runs: open a pasted run, a caption run, a Whisper run, and analyses with units v1, v2 and v3 from fixture folders. Verify: Playwright opens each with transcript, speakers and results as saved and no console errors.
- [ ] 3.8 Compare with the old app: run `7b3d65a` in a separate worktree and the new app on the same copied `data/` and the sample, mock mode. Verify: the same runs, transcript lines, speakers, sentence count and statistics are shown; differences are listed in the change folder and each is either fixed or explained as intended (run address, transcription job).

## 4. Documentation and integration

- [ ] 4.1 Update `AGENT.md` (stack, file map, commands, API changes, state on `globalThis`, test runner, "no build step, no framework" rule replaced) and both READMEs (Node version, `npm run build` before `npm start`, `npm run dev`). Verify: every file, script, route and environment variable named in the docs exists.
- [ ] 4.2 Full check on Windows with real keys: `npm run build && npm start`, run the sample through mock-free analysis, open an existing real run from `data/` by its address, and transcribe a short real video, closing the page once during the transcription. Verify: all steps complete, the transcription finished while the page was closed, no console or server errors; record the result in the change folder.
- [ ] 4.3 Run `npm test`, the Playwright suite and `npm run check` three times. Verify: all green every time, with no assertion removed or loosened in ported tests.

## Workflow follow-up

- Archive this change with spec sync (`/opsx:archive`), then commit with the project's commit message rule.
- Start the second change: publishing analyses and the static read-only site on GitHub Pages.
