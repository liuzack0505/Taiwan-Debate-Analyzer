## Why

Candidate discovery (the OpenRouter call) and the description-based turn-point suggestions only run once, when a transcript is loaded. A run that was loaded before `OPENROUTER_API_KEY` was set ends up with no candidates and a warning ("沒有設定 OPENROUTER_API_KEY…"), and today the only ways to fix it are:

- add every candidate by hand, or
- load the whole video again, which makes a **new run** (a new transcript fetch, possibly a Whisper transcription of many minutes) and leaves the old one behind.

Observed in the code:

- `runSplit()` in `public/app.js` calls `POST /api/speakers`, which does re-run discovery, but it starts the step from scratch: it clears the run's candidates and turn marks in the page and `completeStage` replaces the saved speakers, so anything the user already marked or added is lost, and a finished analysis is thrown away. It is only reachable through the run bar's "從這一步繼續" when the step is not done.
- The existing "從影片說明產生建議" button (`#suggest` → `POST /api/runs/:id/speakers/suggest`) recomputes only the suggested marks from the description saved at the first load. It never calls the model and never refetches the description, so it cannot find candidates and cannot fix a first load where the description fetch failed.

## What Changes

- **A small button in the speakers step**, next to the existing suggestion button: "重新找候選人" (find the candidates again). It is shown when the speakers can be edited, i.e. the same cases as the suggestion button (not for the built-in sample, not while an analysis runs).
- **A new route** `POST /api/runs/:id/speakers/rediscover` that, for the run's saved transcript, fetches the video title and description again (YouTube runs), runs candidate discovery again, and **merges** the result into the saved speaker assignment instead of replacing it:
  - candidates already in the run are kept as they are (name, number, id); a found candidate whose name matches an existing one is not added again; new names are added after them with unused ids (up to the existing limit of 12);
  - the user's own turn marks are kept untouched; suggested marks are recomputed from the fresh description with the merged candidate list (same rules as the existing suggestion route: a suggestion on a cue the user marked is dropped);
  - the moderator found by discovery is used only when the run has none.
- **Clear feedback**: with no key the route answers 409 with a message saying to set `OPENROUTER_API_KEY` in `.env` and restart the server (the key is read at startup); when discovery finds nobody or fails, the run is left unchanged and the page shows the reason; on success the page says how many candidates and suggestions were added.
- **Same safety as other assignment edits**: if the run has a finished analysis and the result changes the assignment, the existing "改動講者會讓已完成的分析作廢" confirmation is shown first and the analysis is discarded; if nothing changed the analysis is kept. Refused while an analysis is running.
- Shared helper: the suggestion merge in the existing `/speakers/suggest` route is moved into one function used by both routes.
- Out of scope: re-reading `.env` without a restart, re-running Whisper, changing the discovery prompt or model, a per-candidate "find again", and removing the existing suggestion button (it still works without a key and without the network).

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `speaker-identification`: the candidates and suggested turn points of an existing run can be found again on request without losing the user's work.

## Impact

- Code: `server.js` (new route, shared merge helper), `lib/speakers.js` (merge of found candidates into saved ones, unit-testable), `public/index.html` (button), `public/app.js` (handler and status text), tests (`test/speakers*.test.js`, `test/speakers-server.test.js`), `AGENT.md` (endpoint list), README if it lists the buttons.
- Dependencies: none. File format unchanged (`speakers.json` keeps `manual`, `tier`, `candidates`, `marks`, `meta`…).
- Privacy: the same data goes to OpenRouter as at the first load (title, description, transcript opening); the existing disclosure text already covers it.
- Assumption: "turn point suggestions" means the description-based suggested marks (the existing `suggested: true` marks). The request wanted a *rerun*, so existing user work is merged rather than replaced; this is the one behavioural choice to confirm.
