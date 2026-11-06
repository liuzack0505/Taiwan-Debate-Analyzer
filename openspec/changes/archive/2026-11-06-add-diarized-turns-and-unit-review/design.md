# Design

## Context

- Transcription (`cloud-asr.ts`) sends the audio in pieces of about 2 minutes, cut at quiet points, and asks MAI-Transcribe-2 for text and word times. `source.ts` turns the characters into cues (one cue per punctuation mark) and converts them to Traditional characters. With a reference transcript and no times, the audio is still transcribed for the times.
- The speaker step keeps marks `{ cue, speaker, suggested? }` in `speakers.json`. Before this change `suggestMarks` made suggestions only from a time schedule in the description; `mergeSuggestedMarks` replaces old suggestions and never a user mark. `POST /api/speakers` already calls a chat model to find the candidates, as a stream with progress.
- The section list (`SectionBand.svelte`) lists every turn with a type select; every turn starts unclassified (`debate-sections`). Changing marks of a run with an analysis discards the analysis after a confirmation (`sameAssignment` decides what counts as a change).
- Units (version 4) are split by `splitAll` at the start of an analysis and saved as `groups` in `analysis.json`. `buildSentences(..., { version: 4, groups })` rebuilds the same units on the page and the server, and merges units under `MIN_UNIT_CHARS`.
- Test on 2026-11-06, whole TVBS stream of the 2026 Taipei debate (64 pieces) with diarization: segments and words get `speaker`; all 52 ETtoday turn starts are explained (45 at a voice change within 3 s, 3 at piece borders, 4 after a break or another host turn); 2 false changes of 90, from a 「嗯，」; a label never mixed two people inside a piece; labels restart in every piece; the two hosts have two labels.
- This change modifies `discourse-units`, which the unarchived change `add-questioning-and-cross-exam-analysis` adds. That change is archived first.

## Goals / Non-Goals

**Goals:**
- The user checks turn points and speakers instead of placing them.
- Every turn point has a speaker and a type when the user opens the step, so the user checks instead of choosing.
- Unit splitting is a step of its own (step 3 of 5), so the user starts it, sees the units, and pays for the analysis only after that.
- A mark change costs a new split only for the turns it touched.

**Non-Goals:**
- Editing unit boundaries by hand (the user decided against it).
- A model that moves the turn points: they stay at the voice changes, which matched 45 of 52 ETtoday turns.
- Suggestions for runs with no voice segments.
- Linking voice labels across pieces with overlapping pieces (see Open Questions).
- Diarization for runs that are not transcribed in the cloud.

## Decisions

**1. Diarization is always asked for, and refused requests fall back.**
`transcribeChunk` adds `provider: { options: { azure: { diarization: { enabled: true } } } }`. When the service refuses the request (400), the piece is sent again without the option, in the same way as a refused keyword list. `transcribeAudio` returns the segments of each piece with times moved to the video and the piece index.
*Alternative:* a setting to switch it on. It costs nothing extra and only adds data, so a setting is not needed.

**2. Voice segments are saved in the transcript, apart from the cues.**
`transcript.json` gets `voices: [{ piece, voice, start, end, text }]` (text in Traditional characters). The cues stay as they are. Suggestions find the cue by time, so the voices work also when the cue text comes from a reference transcript.
*Alternative:* a voice label on every cue. A cue can hold two voices, and the reference path makes cues from another text, so labels on cues would be wrong in both cases.

**3. Turn points come from the voices; names come later.**
`voiceTurns(voices)` (pure, in `voices.ts`):
1. Drop segments under 1 s or with fewer than 3 characters (they join the voice around them).
2. Join neighbouring segments with the same label in the same piece into one voice turn.
3. Every voice turn starts a candidate turn point: at a change of label inside a piece and at every piece border.

After the turn model (Decision 4) names them, a turn point goes on the cue whose start is closest to its time, and a turn point with the same speaker as the one before it is removed (two hosts, a candidate who goes on across a piece border). The description schedule (`suggestMarks`, `parseSchedule`) is removed: it is no longer a source of suggestions.

**4. The turn model names every voice turn and gives its type.**
`nameTurns({ turns, candidates, moderator, description })` in a new `turn-names.ts`:
- Input: the candidates with their ids, the moderator, the video description, and the numbered voice turns, each with its time, piece, label and text. The prompt says that one label in one piece is always one person, that labels start again in every piece, and that the moderator hands the floor over by name (「請沈伯洋先生回答」).
- Output: JSON with one entry per number: `speaker` (a candidate id, `mod` or `other`) and `kind` (`statement`, `question` or `cross`). An answer that is not one of these, or a missing number, leaves that turn unknown.
- Batches of about 40 voice turns, each with the last 5 voice turns of the previous batch (and their names) as context, sent with `SPLIT_CONCURRENCY`.
- Model: `TURN_MODEL`, default `anthropic/claude-haiku-5.5`.
- It runs in `POST /api/speakers` right after the candidates are found, in the same request, and in "suggest again" and "rediscover". With no key or in mock mode it sends nothing and every voice turn is unknown.
*Alternative:* fixed text rules (handovers, host words, 「我是」, near matches of a name). They were built and measured first (44 of 52 turn starts named, none wrong, 5 left for the user), but they fit one broadcaster's words; the user chose the model so other videos work without new rules, and so the same call gives the turn types.

**5. A voice without a name is a mark that needs a speaker.**
A turn the model does not name (Decision 4) becomes such a mark. `Mark` gets `unknown?: true` (only together with `suggested`). Such a mark is saved with the speaker `other`, so the assignment stays valid. The transcript shows it with a "選擇講者" tag, and the step shows how many remain. Choosing a speaker makes it an ordinary mark. The unit step refuses to start (409) while any mark is unknown, and the page says why. `validateMarks` accepts `unknown` only as `true` with `suggested`.
*Alternative:* the host by default. A wrong default would be classified without anyone noticing, which is worse than one question to the user.

**6. Unit splitting is a fifth recorded step, `units`.**
`STAGES` becomes `transcript, speakers, units, analysis, summary` (server `runs.ts`, client `util.ts`), with the labels 切分單位 for the step and `?step=units` for the address. The step's result is `units.json`: `{ model, turns: [{ speaker, from, to, starts, fallback }] }`, one entry per turn, keyed by its speaker, first cue and last cue.
*Alternative:* keep the units in `speakers.json` and show them in the speaker step. The user asked for a separate step: it gives the split its own state, view and redo, like every other paid step.

**7. A speaker change keeps the units of unchanged turns.**
The generic rule "completing a step discards every later step" stays for the analysis and the summary. For the unit step, saving a changed assignment filters `units.json` to the entries that still match a turn, and sets the step to done only when every turn has an entry, else pending (the file is kept). `sameAssignment` decides, as today, whether anything changed at all.

**8. The unit step is a background job.**
`POST /api/runs/:id/units` starts it and `POST /api/runs/:id/units/cancel` stops it; the progress uses the run's progress report, as the analysis does. The job splits only the turns without an entry, with `splitTurn` and `SPLIT_CONCURRENCY`, and writes `units.json` after each batch, so a cancel or a failure keeps what is done. It refuses (409) while marks are unknown (Decision 5), or while the analysis or the summary runs. In mock mode or with no key every turn uses the fallback at once. Completing it discards the analysis and the summary, as completing any step does.

**9. The analysis reads the units; it no longer splits.**
`startAnalysis` (restart) refuses (409) unless the unit step is done, and builds `groups` from `units.json`. Continue keeps using the `groups` saved in `analysis.json`, so partial analyses are unchanged. `splitAll` leaves the analysis job. A run recorded before this change has no `units` stage and is not filled in (see Migration Plan).

**10. The unit step view shows units read-only.**
A new `UnitsStep.svelte`: a bar with the counts (units, turns without units, fallbacks), the start and cancel controls and the progress, and the transcript (read-only `Transcript.svelte`) with a thin line at the first cue of each unit. The units are built with `buildSentences(..., { version: 4, groups })`, so short units are merged as in the analysis. The notice about external processing in this step names the unit split. `StepBanner`, the run tiles and `HowSteps` show five steps.

**11. A test fixture of voice segments.**
The voice segments of the TVBS test (`j4s2_44yHJE`) are saved as `test/fixtures/tvbs-voices-2026.json` (no audio). The tests for Decisions 3 and 4 use it. A script measures the suggestions against the ETtoday turns (turn starts found, false turn points, names right, names left unknown), as `measure-units.ts` does for units.

**12. The turn types fill the section list.**
The `kind` of the first voice turn of each turn is the type the model suggests. Saving the suggestions fills, in `sections`, only the turns that have no type yet; a type the user chose is never replaced. The user changes types in the section list as before. The section list has no control to split a turn: a turn is the stretch between two turn points. The saved `breaks` (splits made before) are removed from `speakers.json`, the section list and the analysis; they are not read.
*Alternative:* replace every type on "suggest again". That would undo the user's choices.

**Measured with the rules (baseline, task 2.4 before the model, 2026-11-06)** with `scripts/measure-turns.ts` on the TVBS fixture (no keyword list, so names are often misheard) against the 52 ETtoday turn starts:
- 46 turn starts have a suggestion within 3 s: 44 with the right speaker, 2 left for the user, none with a wrong speaker. The 6 without one are host turns after other host speech or after a break, and the TVBS media question (the app counts media askers as the moderator, so no turn is right there).
- 91 suggestions: 44 are not at an ETtoday turn start; 41 of them are host handovers that the text record left out, none is a candidate, 3 are left for the user. 5 suggestions in all need the user's choice.
- Filler limits from 0.5 s / 2 characters to 2 s / 5 characters give the same result; 3 s / 8 characters drops short host handovers (34 right names instead of 44). The limits stay at 1 s and 3 characters. The 3 s limit between a description suggestion and a voice change could not be measured: this video's description has no schedule.
- Without the host-word rule, unknown suggestions went from 5 to 16.
- Two rules came from the measurement: a piece that starts after the host handed over (「請開始」) with no name does not take the host as its speaker, and that voice is a turn point to choose; 「X的提問」 refers back to a question and is not a handover.

**Measured with the turn model (task 2.10, 2026-11-06)** with `scripts/measure-turns.ts` (Haiku 5.5, the same fixture, 143 voice turns, 4 requests of 40):
- Cost US$0.012 and 22 s for the whole 2-hour debate.
- 47 of 52 turn starts have a suggestion within 3 s: 45 with the right speaker, none unknown. The 2 others are the TVBS and SET media askers, which the model names `other` (right by the prompt; the script counts every non-candidate as the host). No candidate turn has a wrong name. The 5 without a suggestion are host turns after other host speech, as with the rules.
- 93 suggestions; no voice turn is left unknown (the rules left 5).
- Turn types: 49 of 52 turns match the fixture's `section`. The 3 others are at the edges of a section: two cross-examination turns read as the question round, and the host's turn that opens the media questions read as cross-examination.
- So the turn model names at least as many turn starts as the rules (45 against 44), with no more wrong names, and Haiku 5.5 stays the default.

## Risks / Trade-offs

- [The model gives a wrong name or type that looks right] → Every suggestion keeps the "suggested" tag until the user touches it; the measurement checks the wrong rate before the default is kept.
- [The text of the debate goes to one more external service call] → The speaker step names the turn model in its notice about external processing.

- [The diarization option is changed or removed by the provider] → A refused request falls back to no diarization, and the run works as before.
- [Runs with no voice segments lose the description suggestions] → Accepted: the user marks the turns by hand there.
- [Labels within a piece are wrong in fast exchanges or over speech] → The test had none in 91 minutes, but only one debate was tested; the user checks every suggestion.

## Migration Plan

None, by the project principle (AGENT.md): no code makes runs saved before this change work. `readRun` fills no missing stage (neither `units` for four-step runs nor `summary` for three-step runs), and `breaks` in `speakers.json` are ignored. Such runs may break or show less; the owner makes new runs. Rollback: older code keeps the extra stage key in `run.json` but does not use it, ignores `voices` and `units.json`, splits units again at the start of an analysis as before, and `validateMarks` drops the `unknown` key.

## Open Questions

- Whether the batch size (40) and context (5) need tuning on other videos; one debate gave no failed batch.
- Whether overlapping pieces are worth adding to link labels across pieces; decided after more videos are measured.
