# Proposal

## Why

Today the user must place every turn point by hand: the only suggestions come from a time schedule in the video description, and most debate videos have none (the 2026 Taipei debate stream needs about 90 turn points). The speech model we already use, MAI-Transcribe-2, can also tell where the voice changes. A test on that whole debate found every turn start, with 2 false changes out of 90. So the user can check suggested turns instead of finding them. The units that Haiku cuts are made only when the analysis starts and are seen only in the results, so the user cannot see them before paying for the classification.

## What Changes

- Transcription asks the speech model for speaker diarization and keeps the voice segments: the time, the voice label (it starts again in every audio piece) and the text of each segment.
- The speaker step makes a turn point at each voice change inside an audio piece and at each piece border. Very short segments (a filler such as 「嗯」) do not make a turn point.
- The turn model (Haiku 5.5 by default) reads the voice segments with the candidates, the moderator and the video description, and gives every turn point a speaker and a turn type (statement, question round or cross-examination). A turn point with the same speaker as the one before it is removed, so the turns join. A turn point that the model cannot name is marked as not known, and the page asks the user to choose. Every speaker and every type stays editable.
- **BREAKING** The time schedule in the video description no longer makes suggestions by itself; the description is only context for the turn model. A run with no voice segments gets no suggestions.
- The turn types fill only the turns that are still unclassified; a type the user chose is never replaced.
- Unit splitting becomes a step of its own, so the pipeline has five steps: video source, speaker segmentation, **unit splitting**, sentence classification and policy summary. The user starts it; it splits every turn with the unit model (Haiku 5.5 by default) and shows the transcript with the start of each unit. The user cannot edit the units. When turn points change later, only the turns that changed must be split again. The analysis needs the unit step to be done and no longer splits.
- A suggested turn point with no known speaker holds back the unit step until the user chooses the speaker.
- Runs with no voice segments (a reference transcript with times, the built-in sample) get no suggestions; the user marks the turns by hand.
- **BREAKING** No compatibility for runs saved before this change: a run without a `units` or `summary` stage is not filled in, and turn splits saved in the section list are no longer read. The owner makes new runs.

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- `audio-transcription`: the cloud transcription also asks for diarization and keeps the voice segments with the transcript.
- `speaker-identification`: turn starts are suggested from voice changes, with speakers and turn types from the turn model or marked as not known; the description schedule no longer makes suggestions.
- `debate-sections`: the turn model suggests the type of each turn, and the user can change it; a turn can no longer be split in the section list. This capability is added by `add-questioning-and-cross-exam-analysis`.
- `discourse-units`: units are made in their own step, shown there read-only, and kept for the turns that did not change; the analysis needs them and no longer splits. This capability is added by the change `add-questioning-and-cross-exam-analysis`, which must be archived before this change.
- `analysis-runs`: a run has five recorded steps; a speaker change discards only the units of the changed turns.
- `app-shell`: the banner, the run tiles and the step address show five steps.

## Impact

- Code: `cloud-asr.ts` and `source.ts` (diarization option, voice segments), `transcription.ts` (save them), `voices.ts`, `speakers.ts` and the speaker routes (turn points from voices, a new turn-model job, no description schedule), `SectionBand.svelte` (types from the model, no split control), `runs.ts` (fifth stage, keeping units of unchanged turns), `unit-split.ts`, new routes to start and cancel the unit step, `analysis.ts` (use saved units), a new `UnitsStep.svelte`, `StepBanner.svelte`, `Workspace.svelte`, run tiles, `SpeakersStep.svelte`, `Transcript.svelte`, `app.svelte.ts`, `util.ts`, `types.ts`.
- Data: `transcript.json` gains `voices`; a new `units.json`; `run.json` gains the `units` stage; `speakers.json` loses `breaks`. No migration of files, and older runs are not read in the new shape.
- External: the same requests to the speech model, with one more option; a new request to the turn model in the speaker step (the text of the voice segments and the description; a few US cents per debate), which the speaker step must disclose; the unit split requests move from the analysis step to the new unit step. The disclosure in the unit step must name the unit split.
- Order: archive `add-questioning-and-cross-exam-analysis` first, because this change modifies its `discourse-units` and `debate-sections` specs.
