## MODIFIED Requirements

### Requirement: Three recorded steps
A run SHALL have three steps: fetching the transcript, assigning speakers, and the Jev category analysis. Each step's result SHALL be written to the run folder when the step finishes, except the analysis step, whose partial result is also written after every batch, and the speaker step, whose result is written again whenever the user changes the assignment. Each step SHALL have a recorded state of pending, running, done or failed, with start and finish times and, for a failed step, the error message.

#### Scenario: Transcript step result saved
- **WHEN** a transcript has been fetched
- **THEN** the run folder contains the cues and source information, and the transcript step is done

#### Scenario: Speaker step result saved
- **WHEN** the candidates have been found or the user changes the assignment
- **THEN** the run folder contains the candidates, the user's turn-start marks and the speaker labels derived from them, and the speaker step is done

#### Scenario: Analysis step result saved
- **WHEN** the Jev analysis finishes
- **THEN** the run folder contains the labels, response links, manual overrides and model/token information, and the analysis step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

### Requirement: Later steps are reset when an earlier one is redone
When a step is completed again, the system SHALL discard the saved result of every later step of that run and mark those steps pending. Saving a changed speaker assignment completes the speaker step again.

#### Scenario: Re-split
- **WHEN** the user changes the speaker marks of a run with a finished analysis
- **THEN** the analysis result is removed and the analysis step is pending

### Requirement: Interrupted steps
When the server starts, any step still recorded as running SHALL be marked failed with an interruption message.

#### Scenario: Server killed mid-split
- **WHEN** the server is restarted after being stopped while the candidates were being found
- **THEN** that run's speaker step shows failed (interrupted) and can be started again

### Requirement: Reopen and resume
The user SHALL be able to open any recorded run to see its saved results, and for a run whose next step is pending or failed, to continue from that step without repeating the steps that are done.

#### Scenario: Reopen a finished run
- **WHEN** the user opens a run whose three steps are done
- **THEN** the transcript, speakers, any saved corrections and the analysis results are shown as they were saved, without any model or network call

#### Scenario: Resume after failed split
- **WHEN** the user opens a run whose transcript step is done and speaker step failed
- **THEN** a control continues from the speaker step using the saved transcript and the transcript is not fetched again
