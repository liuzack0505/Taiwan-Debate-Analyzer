# Tasks

## 1. Voice segments from transcription

- [x] 1.1 In `cloud-asr.ts`, send the diarization option with every piece and send the piece again without it when the service refuses it (400); make `transcribeAudio` return the voice segments of each piece with times in the video, the piece index and the label; verify unit tests with a mocked service for segments, a refused option, and a piece without labels.
- [x] 1.2 In `source.ts` and `transcription.ts`, convert the segment text to Traditional characters and save `voices` in `transcript.json`, also on the reference path that still transcribes the audio; verify a transcript test that the voices are saved and that a run without them opens unchanged.
- [x] 1.3 Save the voice segments of the TVBS test (`j4s2_44yHJE`, from the 2026-11-06 test in the scratchpad) as `test/fixtures/tvbs-voices-2026.json` (no audio), with the matching ETtoday turn starts in seconds; verify a fixture test that it loads and every piece index is in range.

## 2. Suggestions from voices

- [x] 2.1 (Replaced by 2.5) Fixed naming rules: handover with a candidate's name, floor-giving words, 「我是」, near matches of a name.
- [x] 2.2 Add `suggestFromVoices` (Decision 3): drop fillers, a turn point at each change of named voice inside a piece, piece borders only when the names differ; verify unit tests for each scenario of the spec, including the 「嗯，」 filler.
- [x] 2.3 Combine the description and the voices in the first suggestions of `POST /api/speakers` and in `suggest` and `rediscover`, through `mergeSuggestedMarks`.
- [x] 2.4 Add `scripts/measure-turns.ts` and record the rule baseline in design.md.
- [x] 2.5 In `voices.ts`, remove the naming rules and the carry across pieces; add `voiceTurns` (Decision 3): fillers dropped, neighbouring segments of one label in one piece joined, one voice turn at each label change and at each piece border; verify unit tests with the fixture (turn count, a 「嗯，」 filler, a piece border).
- [x] 2.6 Add `turn-names.ts` with `nameTurns` (Decision 4): the prompt, batches of about 40 voice turns with 5 turns of context, `TURN_MODEL` (default Haiku 5.5), validation of `speaker` and `kind`, unknown for missing or bad answers, nothing sent with no key or in mock mode; verify unit tests with a mocked chat for a good answer, a bad id, a missing number and a failed request.
- [x] 2.7 Make the suggestions: named voice turns on the closest cue, a turn point with the same speaker as the one before removed, unknown turns as unknown marks; remove `suggestMarks`, `parseSchedule` and `allSuggestions`; call it in `POST /api/speakers`, `suggest` and `rediscover`, through `mergeSuggestedMarks`; verify route tests with a mocked chat that user marks are kept and that a run without voices gets no suggestions.
- [x] 2.8 Fill the turn types (Decision 12): save the model's kind for the turns that have no kind in `sections`, keep the user's kinds; verify unit tests and a route test for "suggest again" over a user kind.
- [x] 2.9 Name the turn model in the speaker step's notice about external processing; verify a component test.
- [x] 2.10 Measure the turn model on the TVBS fixture with `scripts/measure-turns.ts` (names right, unknown and wrong at the 52 turn starts; types against the fixture's `section`; cost and time); record it in design.md; keep Haiku 5.5 as the default only if it names at least 44 turn starts right with no more wrong names than the rules.

## 3. Marks that need a speaker

- [x] 3.1 Add `unknown?: true` to `Mark`; make `validateMarks` accept it only with `suggested`, drop it when the user chooses a speaker for the mark (also 「其他」), keep it when the mark is moved (it still needs a speaker), and never drop an unknown mark as a repeat; verify unit tests.
- [x] 3.2 Make the unit step refuse to start (409) while a mark is unknown, with the count in the message; verify a route test.
- [x] 3.3 In `Transcript.svelte` and `SpeakersStep.svelte`, show unknown marks with a "選擇講者" tag and the number left, and let the speaker list set them; show the message on the unit step; verify component tests and an e2e test that choosing a speaker clears the tag.

## 4. The unit step

- [x] 4.1 Add the `units` stage after `speakers` in `runs.ts` and the client `util.ts` (label 切分單位, `?step=units`), with `units.json` as its result; fill a missing stage when an older run is read (done if the analysis is not pending, else pending); verify `runs-server.test.ts` cases for a new run, a four-step run with and without an analysis, and that completing the unit step resets the analysis and the summary.
- [x] 4.2 On a saved speaker change, keep the `units.json` entries that still match a turn and set the unit step to done only when every turn has one (Decision 7); verify `speakers-marks.test.ts` cases for a moved mark (two turns lose their units, the step is pending), a save with the same turns (the step stays done), and that the analysis and summary are still discarded.
- [x] 4.3 Add the unit job with `POST /api/runs/:id/units` and `/units/cancel` (Decision 8): split only turns without units, save after each batch, report progress, fallback in mock mode or with no key, refuse while marks are unknown or the analysis or summary runs; verify route tests with a mocked chat for progress, cancel and restart, a second start that sends nothing, and the refusals.
- [x] 4.4 Make the analysis restart refuse unless every turn has units, build `groups` from `units.json`, and remove the split from the analysis job; keep continue on the saved `groups`; verify analysis tests that no split request is sent and that an older run without `units.json` is refused with a message that names the unit step.
- [x] 4.5 Add `UnitsStep.svelte` and wire it into `Workspace.svelte` and `app.svelte.ts` (Decision 10): counts, start and cancel, progress, the read-only transcript with a line at the first cue of each unit built with `buildSentences` version 4, and the external processing notice; move on to sentence classification when the step ends with no step chosen; verify component tests and an e2e test that runs the step on a sample run with the mock chat and then starts the analysis.
- [x] 4.6 Show five steps in `StepBanner.svelte`, the run tiles and `HowSteps.svelte`; verify the banner and tile tests and the e2e tests that count or name the steps.

## 4b. Section list

- [x] 4.7 Remove the control that splits a turn from the section list, make every row a button that seeks the video and scrolls the transcript to the turn's first sentence with a short mark, and widen the time column for times over one hour; verify component tests and the sections e2e test.

## 4c. No compatibility for old runs (AGENT.md principle)

- [x] 4.8 Remove both stage fills in `readRun`: the missing `units` stage (four-step runs) and the missing `summary` stage (three-step runs), and their tests; verify `runs-server.test.ts` and the client tests have no three-step or four-step case left.
- [x] 4.9 Remove `breaks` (turn splits) from `speakers.json` validation and saving, `sectionRows`, `SectionBand.svelte` (the "併回上一段" button), `app.svelte.ts` and the analysis; verify unit, component and e2e tests have no split or merge case left.
- [x] 4.10 Remove tests and fixtures that only check older runs for this change's data (a run without `voices`, a four-step run); verify `npm test`.

## 5. Documents and checks

- [x] 5.1 Update `AGENT.md`, `README.md` and `README.en.md` (voices in the transcript, turn points from voices named by the turn model, turn types from the model, no description schedule, no split control in the section list, marks that need a speaker, the five steps and the unit step); verify the docs name no removed behavior.
- [x] 5.2 Run `npm run check`, `npm test` and `npm run test:e2e`; then make a new run of the TVBS video in the app and check by hand that the suggested turns, names and types match the measurement.

## Workflow follow-up

- Archive `add-questioning-and-cross-exam-analysis` before this change, because this change modifies its `discourse-units` spec.
