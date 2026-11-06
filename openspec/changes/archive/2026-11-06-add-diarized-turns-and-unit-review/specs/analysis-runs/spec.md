# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Four recorded steps`
- TO: `### Requirement: Five recorded steps`

## MODIFIED Requirements

### Requirement: Five recorded steps
A run SHALL have five steps: fetching the transcript, assigning speakers, splitting the turns into units, the Jev category analysis, and the policy summary. Each step's result SHALL be written to the run folder when the step finishes, except the unit step, whose result is also written after every batch of turns, the analysis step, whose partial result is also written after every batch, the summary step, whose result is written after every candidate, and the speaker step, whose result is written again whenever the user changes the assignment. Each step SHALL have a recorded state of pending, running, done or failed, with start and finish times and, for a failed step, the error message. The unit step and the summary step SHALL stay pending until the user starts them.

#### Scenario: Transcript step result saved
- **WHEN** a transcript has been fetched
- **THEN** the run folder contains the cues and source information, and the transcript step is done

#### Scenario: Speaker step result saved
- **WHEN** the candidates have been found or the user changes the assignment
- **THEN** the run folder contains the candidates, the user's turn-start marks and the speaker labels derived from them, and the speaker step is done

#### Scenario: Unit step result saved
- **WHEN** every turn has been split into units
- **THEN** the run folder contains the units of every turn, with the model used and the turns that used the fallback, and the unit step is done

#### Scenario: Analysis step result saved
- **WHEN** the Jev analysis finishes
- **THEN** the run folder contains the labels, response links, manual overrides and model/token information, and the analysis step is done

#### Scenario: Summary step result saved
- **WHEN** the policy summary finishes for every candidate
- **THEN** the run folder contains each candidate's directions, ideas and the sentences they were made from, and the summary step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

### Requirement: Later steps are reset when an earlier one is redone
When a step is completed again, the system SHALL discard the saved result of every later step of that run and mark those steps pending. Saving a changed speaker assignment completes the speaker step again; for the unit step it SHALL discard only the units of the turns that changed, and the unit step SHALL be done only when every turn still has units. The summary is the last step, so redoing any earlier step discards it.

#### Scenario: Re-split
- **WHEN** the user changes the speaker marks of a run with a finished analysis
- **THEN** the analysis result is removed, the analysis step is pending, and only the changed turns lose their units

#### Scenario: Summary discarded
- **WHEN** the analysis of a run with a finished summary is completed again
- **THEN** the summary result is removed and the summary step is pending

#### Scenario: Units split again
- **WHEN** the unit step is completed again after a speaker change
- **THEN** the analysis and the summary results are removed and those steps are pending

### Requirement: Run list with current states
The home page SHALL show the recorded runs as tiles, newest first, each with its source or title, creation time and the current state of its five steps: video source, speaker segmentation, unit splitting, sentence classification and policy summary. The state of a step that is running in the open run SHALL be visible in the step banner while it runs.

#### Scenario: Viewing past runs
- **WHEN** the user opens the home page
- **THEN** every recorded run is listed as a tile with its step states

#### Scenario: Live state
- **WHEN** a step of the open run is running, finishes or fails
- **THEN** the displayed state of that step in the step banner changes accordingly without a page reload
