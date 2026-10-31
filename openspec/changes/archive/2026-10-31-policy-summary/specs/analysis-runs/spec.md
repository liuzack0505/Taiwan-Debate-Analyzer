## RENAMED Requirements

- FROM: `### Requirement: Three recorded steps`
- TO: `### Requirement: Four recorded steps`

## MODIFIED Requirements

### Requirement: Four recorded steps
A run SHALL have four steps: fetching the transcript, assigning speakers, the Jev category analysis, and the policy summary. Each step's result SHALL be written to the run folder when the step finishes, except the analysis step, whose partial result is also written after every batch, the summary step, whose result is written after every candidate, and the speaker step, whose result is written again whenever the user changes the assignment. Each step SHALL have a recorded state of pending, running, done or failed, with start and finish times and, for a failed step, the error message. The summary step SHALL stay pending until the user starts it.

#### Scenario: Transcript step result saved
- **WHEN** a transcript has been fetched
- **THEN** the run folder contains the cues and source information, and the transcript step is done

#### Scenario: Speaker step result saved
- **WHEN** the candidates have been found or the user changes the assignment
- **THEN** the run folder contains the candidates, the user's turn-start marks and the speaker labels derived from them, and the speaker step is done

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
When a step is completed again, the system SHALL discard the saved result of every later step of that run and mark those steps pending. Saving a changed speaker assignment completes the speaker step again. The summary is the last step, so redoing any earlier step discards it.

#### Scenario: Re-split
- **WHEN** the user changes the speaker marks of a run with a finished analysis
- **THEN** the analysis result is removed and the analysis step is pending

#### Scenario: Summary discarded
- **WHEN** the analysis of a run with a finished summary is completed again
- **THEN** the summary result is removed and the summary step is pending

### Requirement: Run list with current states
The UI SHALL show a list of recorded runs, newest first, each with its source or title, creation time and the current state of its four steps. The state of a step that is running in the open run SHALL be visible while it runs.

#### Scenario: Viewing past runs
- **WHEN** the user opens the page
- **THEN** every recorded run is listed with its four step states

#### Scenario: Live state
- **WHEN** a step of the open run is running, finishes or fails
- **THEN** the displayed state of that step changes accordingly without a page reload

### Requirement: Reopen and resume
The user SHALL be able to open any recorded run to see its saved results, and for a run whose next step is pending or failed, to continue from that step without repeating the steps that are done. Each run SHALL have its own address, `/runs/<id>`: opening a run SHALL show that address, and loading that address SHALL open the run.

#### Scenario: Reopen a finished run
- **WHEN** the user opens a run whose transcript, speaker and analysis steps are done, with or without a summary
- **THEN** the transcript, speakers, any saved corrections, the analysis results and any saved summary are shown as they were saved, without any model or network call

#### Scenario: Resume after failed split
- **WHEN** the user opens a run whose transcript step is done and speaker step failed
- **THEN** a control continues from the speaker step using the saved transcript and the transcript is not fetched again

#### Scenario: Open a run from its address
- **WHEN** the user loads `/runs/<id>` for a recorded run, or reloads the browser while that run is open
- **THEN** that run opens as if it were chosen from the run list

#### Scenario: Opening a run changes the address
- **WHEN** the user opens a run from the run list, or a new run is created
- **THEN** the browser address becomes `/runs/<id>` for that run, and the browser back button returns to the previous address

#### Scenario: Unknown or malformed run address
- **WHEN** the user loads `/runs/<id>` with an id that is not a UUID or is not recorded
- **THEN** the page says that the analysis was not found and shows the run list

#### Scenario: Next step is the summary
- **WHEN** the user opens a run whose analysis is done and whose summary step is pending
- **THEN** the run bar offers the summary as the next step
