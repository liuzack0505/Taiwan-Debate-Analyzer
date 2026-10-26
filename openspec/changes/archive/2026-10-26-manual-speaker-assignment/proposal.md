## Why

The speaker split is one long LLM call over the whole transcript. It takes minutes (the progress text says so), runs on a free model that is rate-limited and sometimes fails, and its accuracy is not good enough: turns are mis-assigned, and the user has no way to fix a wrong turn except to run the whole call again. The same call also corrects candidate names and suggests trims. With Breeze now writing candidate names correctly (30 of 31 mentions), name correction has little left to do.

The user wants to assign the speakers themselves. A debate has about 20-30 turns, so marking where each turn starts is a few dozen clicks, and the result is exactly what the user wants.

## What Changes

- **Remove the LLM speaker split** (including its candidate-name correction and its "suggest trimming" part). `POST /api/speakers` no longer calls the split model.
- **Keep one small LLM call for the candidate names.** Candidate discovery (title and description first, then the transcript opening) stays, because it is fast and it also feeds the Whisper name hint. When it finds nobody, or no OpenRouter key is set, the user adds the candidates by hand; the missing key no longer blocks anything.
- **Turn starts are suggested from the video description.** Many debate videos list their schedule in the description ("2:35 侯友宜先生", "12:47 賴清德先生", ...). The system reads it and turns the lines that name a candidate into suggested turn starts (snapped to the nearest transcript line) and, for a line that names the moderator, a host turn start. Only the times the description lists are used (no time per turn is assumed), so the host's turns after each candidate are marked by the user. On the long test video, the 9 candidate lines are within 0.5-8.7 s of the turns the earlier LLM split found. The suggestions are the initial marks of a run that has none, shown as "suggested" until the user confirms or changes them; the user can confirm all or clear all, and can ask for the suggestions again later.
- **The user marks turn starts.** The transcript starts as one speaker, the host. The user clicks a line, chooses who starts speaking there (host, a candidate, other, or "skip"), and that speaker holds until the next mark. A mark can be changed or removed. "Skip" replaces the old trimmed flag: those cues stay visible, dimmed, and are not analyzed.
- **The user can edit the candidates** (add, rename, set the ballot number, remove), so the marks always have someone to point at.
- **Marks are saved with the run** as they are made. Because a saved analysis is tied to the speakers it was built from, changing the marks of a run that has an analysis discards that analysis (the page asks first).
- **Old runs keep working.** A run saved with the LLM split opens as before (its speakers, corrections and trim flags are shown); editing it starts from those speakers, converted to marks. Saved corrections stay applied.
- **Disclosure text** now says only the title, description and the transcript opening go to OpenRouter, and only for finding candidates.
- **Delete the code and tests of the LLM split** (prompts, segment validation, name-correction filter, the re-split button and the corrections list in the UI).
- Out of scope: suggestions from any source other than the description's schedule (host-opening rules, Jev turn detection, diarization), keyboard shortcuts for marking, name correction of any kind.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `speaker-identification`: speakers are assigned by the user from turn-start marks instead of by a model; the candidate editing and skip marks are added; name correction, the one-pass split and its validation are removed; the key is needed only for finding candidates.
- `analysis-runs`: the speaker step records the user's marks, and its result no longer includes a model or corrections for new runs.

## Impact

- Code: `server.js` (`/api/speakers` becomes discovery only; `PUT /api/runs/:id/speakers` accepts marks and candidates for every run kind), `lib/speakers.js` (remove `identify` and its helpers; add `segmentsFromMarks`, `marksFromSpeakers`, mark validation), `public/app.js` and `public/index.html` (mark control, candidate editor, remove the re-split button, corrections list, trim note), tests, README/AGENT.md.
- Data: `speakers.json` gains `marks` and `manual: true`; old files are read as before.
- Time: the speaker step goes from minutes to seconds for discovery plus however long the user takes to mark.
- Risk: marking an unfamiliar 98-minute debate by hand takes effort; the description's schedule removes most of it for videos that have one, and the video sync and the timeline help for the rest. A video with no schedule starts with no suggestions.
