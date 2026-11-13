## MODIFIED Requirements

### Requirement: Later steps are reset when an earlier one is redone
When a step is completed again, the system SHALL discard the saved result of every later step of that run and mark those steps pending. Saving a changed speaker assignment completes the speaker step again; for the unit step it SHALL discard only the units of the turns that changed, and the unit step SHALL be done only when every turn still has units. A speaker save that changes only the kinds of the turns (the speakers of every cue, the turns and the candidates stay the same) SHALL NOT complete the speaker step again: the unit step, the analysis and the summary SHALL keep their results and states. An analysis that classifies no unit (it only does the reply passes again) SHALL NOT discard the summary. A restart of the analysis SHALL discard the summary when it starts. The summary is the last step, so redoing any other earlier step discards it.

#### Scenario: Re-split
- **WHEN** the user changes the speaker marks of a run with a finished analysis
- **THEN** the analysis result is removed, the analysis step is pending, and only the changed turns lose their units

#### Scenario: Only a kind changed
- **WHEN** the user changes the kind of one turn from statement to cross-examination in a run with a finished analysis and a summary
- **THEN** the unit step, the analysis and the summary stay done with their results, and the analysis keeps every label

#### Scenario: Summary discarded
- **WHEN** the analysis of a run with a finished summary is restarted
- **THEN** the summary result is removed and the summary step is pending

#### Scenario: Units split again
- **WHEN** the unit step is completed again after a speaker change
- **THEN** the analysis and the summary results are removed and those steps are pending

## ADDED Requirements

### Requirement: The reply passes can be done again alone
For a version 4 analysis whose candidate units all have a label, the user SHALL be able to do only the reply passes again: the acts of the moderator and media units, the reply links, the answer judgments and the follow-ups. The system SHALL keep the units, the labels and the user's corrections, SHALL send no classification request, and SHALL use the current models and pipeline settings for the reply passes. It SHALL remove the old reply results when it starts.

#### Scenario: Only the reply passes
- **WHEN** the user does the reply passes again on a done analysis with 350 labels and a corrected category
- **THEN** no classification request is sent, the 350 labels and the correction stay, and the host acts, links, judgments and follow-ups are made again

### Requirement: Redoing the reply passes is refused when the labels cannot be kept
The system SHALL refuse to do only the reply passes while the analysis or a later step of the run runs, when the units of the current transcript and speakers differ from the units of the labels, and when a candidate unit has no label.

#### Scenario: Refused while running
- **WHEN** the analysis of the run is running and the user asks for the reply passes again
- **THEN** the request is refused and the running analysis continues

#### Scenario: Labels missing
- **WHEN** the classification stopped before every unit had a label
- **THEN** the request is refused and the user continues the analysis instead

### Requirement: Redoing the reply passes can be cancelled and continued
The user SHALL be able to cancel the reply passes. A cancelled or failed run SHALL continue with continue, which does only the reply parts that are missing. The analysis SHALL save the sections that its reply passes used. A continued analysis whose saved sections differ from the current sections SHALL do the links, the answer judgments and the follow-ups again with the current sections.

#### Scenario: Cancel and continue
- **WHEN** the user cancels it in the link pass and then continues
- **THEN** the step is failed with the labels and the saved links kept, and the continued job sends no classification request and does not send the turns that have links again

#### Scenario: Continue after a kind change
- **WHEN** the reply passes were cancelled, the user then changed the kind of a turn, and continues
- **THEN** the links, judgments and follow-ups are made again with the new sections
