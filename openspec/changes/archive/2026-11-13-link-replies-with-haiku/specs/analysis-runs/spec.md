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
- **THEN** the run folder contains the labels, the acts of the moderator and media units, the reply links, the answer judgments, the follow-up kinds, manual overrides, and the model, token and link cost information, and the analysis step is done

#### Scenario: Summary step result saved
- **WHEN** the policy summary finishes for every candidate
- **THEN** the run folder contains each candidate's directions, ideas and the sentences they were made from, and the summary step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

## ADDED Requirements

### Requirement: The reply links are saved after every turn
The analysis SHALL save the reply links of each candidate turn when that turn is done, and the acts of the moderator and media units after every batch. It SHALL send the first turn alone and then the other turns at the same time, up to the link concurrency setting. A continued analysis SHALL send only the turns without saved links and the host units without a saved act. When OpenRouter fails for a turn after its own retries, the analysis SHALL fail with the message and keep the saved links.

#### Scenario: Cancel during the links
- **WHEN** the user cancels the analysis after 20 of 42 turns have links and then continues it
- **THEN** only the 22 other turns are sent, and the links of the 20 turns are not changed

#### Scenario: Progress
- **WHEN** the analysis is in the link pass
- **THEN** the progress names the pass and counts the turns

### Requirement: The link cost is saved
The analysis SHALL save the link model and the sum of the costs that OpenRouter gives for the link requests, in US dollars.

#### Scenario: Cost
- **WHEN** the analysis is done with the default link model
- **THEN** the saved analysis has the link model and the link cost
