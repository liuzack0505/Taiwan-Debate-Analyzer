# Design

## Context

See proposal.md — Why. Observed in the code:

- `POST /api/speakers` (`streamed`) does `find()` (video meta via `getVideoMeta`, `identifyCandidates` when `hasKey()`, otherwise a warning) then `build()` (`suggestMarks` + `assignment`) and records the step with `recordStage`. A failure makes the step `failed`; a `SpeakerError` is turned into a warning with no candidates.
- `POST /api/runs/:id/speakers/suggest` recomputes suggestions from `saved.meta.description`, keeps the user's marks (`!suggested`), drops redundant suggestions, builds with `assignment`, and saves with `save()`, which keeps the finished analysis when `sameAssignment` says the speakers and segments did not change.
- Saved speaker data: `{ manual, tier, candidates, moderator, marks, segments, speakers, corrections, trimmedSeconds, usedMeta, meta: { title, description } }`. Candidate ids are `c1`, `c2`, … (`cleanCandidates` accepts `[\w-]{1,20}`, max 12, not `mod`/`other`/`skip`).
- `hasKey()` reads `process.env.OPENROUTER_API_KEY`, which `server.js` loads from `.env` once at startup.
- The page: `#suggest` handler in `public/app.js` shows `#edit-confirm` when the run has an analysis, calls the route, applies `r.speakers.marks`, resets the analysis state and shows a status text through `setSaveStatus`. `canEditSpeakers()` gates the editing UI (the sample is not editable).

## Goals / Non-Goals

**Goals:** a rerun that can only add (candidates, suggestions) and never removes the user's work; a failure that leaves the run exactly as it was; reuse of the existing save, merge and confirmation paths.

**Non-Goals:** a streaming/cancellable request (the call takes seconds and the page already disables the button), reloading `.env`, touching the transcript or Whisper.

## Decisions

1. **New route `POST /api/runs/:id/speakers/rediscover`, not a reuse of `POST /api/speakers`.** That route replaces the step (candidates and marks are rebuilt from nothing), which is exactly what must not happen here. The new route works from the run's saved transcript and speakers, so the page sends nothing. Alternative: a `merge: true` flag on `/api/speakers` — rejected, that route is a streamed, `recordStage`-wrapped job whose failure marks the step failed; a rerun must not be able to break a finished step.
2. **Order of checks in the route:** run exists and has a transcript and saved speakers (else 409 "請先完成抓字幕和找候選人", as the suggest route); analysis not running (else 409); `hasKey()` (else 409 with the `.env` + restart message); then fetch meta (YouTube sources: `getVideoMeta(source.videoId)`; on `null` keep `saved.meta`), then `identifyCandidates({ meta, cues })`. A `SpeakerError` becomes a 502 with its message; nothing is saved. Any other error is a 500 as usual. The saved step state is never touched on a failure.
3. **Merge is a pure function in `lib/speakers.js`:** `mergeCandidates(existing, found, { max = 12 })` → `{ candidates, added, skipped }`. Match by trimmed name equality (found names are already honorific-stripped, so "侯友宜" matches a user-typed "侯友宜"); an existing entry keeps its id, name and number; a new one gets the first unused `c<k>` and the found number if the number is not taken by another candidate (else `null`); order is existing first, then new; entries beyond `max` count as `skipped`. Alternative: replace the list and remap ids in the marks — rejected, riskier and loses the user's edits.
4. **Suggestions share code with the suggest route.** The block that merges `suggestMarks(...)` into the user's marks (`mine`, `taken`, redundant filter) moves into one function `mergeSuggestedMarks({ saved, suggestions, cues })` in `lib/speakers.js` (or `server.js`) used by both routes, so the rules cannot drift. The rediscover route calls `suggestMarks` with the **merged** candidates, the fresh description and `moderator = saved.moderator ?? found.moderator`.
3b. **Saved fields:** `assignment({ candidates, marks, cues, saved })` is called with `saved` updated with the new `meta` (title and description ≤ 10,000 chars, as `build` does), `usedMeta`, `tier` (kept if the run already had one, else the found tier) and `moderator`. The result goes through the existing `save()`, so an unchanged assignment keeps the analysis and a changed one resets it via `completeStage`, exactly like other edits.
4. **Response:** `{ run, speakers, addedCandidates, skippedCandidates, suggested }`. "Nothing new" is a normal 200 where `addedCandidates` is 0 and the saved data did not change; the page shows "沒有找到新的候選人".
5. **Page:** a `#rediscover` button in the transcript toolbar beside `#suggest` ("重新找候選人", title explains it also reads the video description again and sends the same text to OpenRouter as the first time). Visible under the same condition as `#suggest` (`canEditSpeakers()`). Handler mirrors `#suggest`: `S.analyzing` guard, the `#edit-confirm` flow when the run has an analysis, a "找候選人中…" status and the button disabled while the request runs, then apply `r.speakers` (`S.candidates`, `S.turnMarks`, `applyTurnMarks()`), reset the analysis state only if the response run's analysis is no longer `done`, `loadRuns()`, and a status text: `已加入 N 位候選人、M 個建議` / `沒有找到新的候選人` / the error message. The confirmation is asked before the request whenever an analysis exists, as for `#suggest` (we cannot know beforehand whether the result changes anything).
6. **Tests:** unit tests for `mergeCandidates` (matching by name, id allocation, number clash, limit, order) and `mergeSuggestedMarks`; server tests with the fake OpenRouter already used in `test/speakers-server.test.js` (merge keeps user's candidates and marks; no key → 409 with the message; discovery failure → run unchanged; analysis running → 409; nothing new keeps a finished analysis; changed assignment resets it); a headless-browser check of the button like the one used for the progress change.

## Risks / Trade-offs

- [A rerun adds a wrongly found candidate] → it is added like any candidate and the user can remove it with the existing editor; names are validated against the text as at the first load (no invented names).
- [Name matching misses a differently written name, so the same person is added twice] → the user can delete the duplicate; matching by name only, no fuzzy matching.
- [The confirmation appears even if nothing changes] → same trade-off as the existing suggestion button; the analysis is still kept when the server finds the assignment unchanged.
- [The key is read at startup] → the 409 message says to restart the server; reloading `.env` is out of scope.
- [Video description fetch fails again] → the saved description is used, so the rerun still works for pasted or already-fetched runs.

## Migration Plan

No data migration; additive route and button. Rollback: revert the commit.

## Open Questions

- None blocking. If you want a rerun to *replace* the candidates instead of merging, say so before implementation — it changes decision 3.
