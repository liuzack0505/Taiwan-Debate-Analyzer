# Tasks

## 1. Merge logic

- [x] 1.1 In `lib/speakers.js` add `mergeCandidates(existing, found, { max })` (match by trimmed name, keep existing entries unchanged, new ids = first unused `c<k>`, number only if not taken, existing first, limit counted as `skipped`) and move the suggestion merge of the suggest route into a shared `mergeSuggestedMarks({ saved, suggestions, cues })`; make the existing suggest route use it. Verify: unit tests cover name matching, id allocation, a number clash, the limit of 12 and order, and the existing suggest tests in `test/speakers-server.test.js` / `test/speakers-marks.test.js` still pass unchanged.

## 2. Route

- [x] 2.1 Add `POST /api/runs/:id/speakers/rediscover` in `server.js` (checks in the order of the design: saved transcript and speakers → 409, analysis running → 409, no key → 409 with the `.env` + restart message; refetch meta and keep the saved one if the fetch returns nothing; `identifyCandidates`; `SpeakerError` → 502 with its message and nothing saved; merge candidates and suggestions; save through `save()`; respond with `{ run, speakers, addedCandidates, skippedCandidates, suggested }`). Verify: server tests with the fake OpenRouter cover merge keeping the user's candidates and marks, no key (409 and the run file unchanged), discovery failure (502, run unchanged), analysis running (409), nothing new (200, finished analysis kept) and a changed assignment (analysis reset).

## 3. Page

- [x] 3.1 Add the `#rediscover` button next to `#suggest` in `public/index.html` and its handler in `public/app.js` (same `canEditSpeakers()` visibility, `S.analyzing` guard, `#edit-confirm` flow, disabled with a working status while the request runs, apply the returned candidates and marks, reset the analysis only if the run's analysis is no longer done, status text for added / nothing new / error). Verify: in headless Chrome against the real server with a fake OpenRouter, a run loaded with no key gets its candidates after the button is pressed, the user's own mark and candidate are still there, the error text shows for the no-key case, the button is absent for the built-in sample, and there are no console errors.

## 4. Documentation and final check

- [x] 4.1 Update `AGENT.md` (new endpoint in the list, `mergeCandidates` / `mergeSuggestedMarks` in the `lib/speakers.js` row, the button in the front-end notes) and the README line that lists the speaker buttons, if there is one. Verify: every route, function and button id named in the docs exists in the code.
- [x] 4.2 Run `npm test` three times. Verify: all green every time, with no assertions removed or loosened in existing tests.
