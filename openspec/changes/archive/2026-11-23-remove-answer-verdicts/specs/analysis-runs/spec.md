# Spec Delta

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
- **THEN** the run folder contains the labels, the link of each unit, the discussion points, manual overrides, and the model, token and model cost information, and the analysis step is done

#### Scenario: Summary step result saved
- **WHEN** the policy summary finishes for every candidate
- **THEN** the run folder contains each candidate's directions, ideas and the sentences they were made from, and the summary step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

### Requirement: The reply passes can be done again alone
For an analysis whose candidate units all have a label, the user SHALL be able to do only the reply passes again: the exchange pass and the discussion points. The system SHALL keep the units, the labels, the answers that the recheck model chose for the labels, and the user's corrections of labels, SHALL send no request to Jev, and SHALL use the current models and pipeline settings for the reply passes. It SHALL remove the old reply results when it starts.

#### Scenario: Only the reply passes
- **WHEN** the user does the reply passes again on a done analysis with 350 labels and a corrected category
- **THEN** no request is sent to Jev, the 350 labels and the correction stay, and the links and the points are made again

#### Scenario: The rechecked labels stay
- **WHEN** the user does the reply passes again on an analysis whose labels were rechecked
- **THEN** the labels keep the values that the recheck model chose, and the labels are not asked again

### Requirement: Manual corrections do not replace the analysis and unknown fields are refused
The system SHALL save the user's manual corrections through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction SHALL cover the category, topic, target or defense method of a unit. A correction that equals the model's value SHALL NOT be kept. A correction with an unknown field or value SHALL be rejected.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a detail
- **WHEN** the user changes the target, the topic or the defense method of a unit
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a link or a judgment
- **WHEN** a request carries a correction for a question and a candidate (a key such as `s12:c1`)
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Correct a point
- **WHEN** a request carries the discussion points of a unit or the title of a point
- **THEN** the request is rejected and the saved points are unchanged

#### Scenario: Value that does not exist
- **WHEN** a request carries a field that the system does not know, such as the removed speech act, parent, follow-up kind, answered value, type of non-reply, discussion points or point title, or a topic, defense method, target or other value that the system does not know
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged
