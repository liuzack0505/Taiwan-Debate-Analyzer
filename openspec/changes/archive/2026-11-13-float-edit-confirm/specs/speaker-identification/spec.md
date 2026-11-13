## MODIFIED Requirements

### Requirement: The turn points are saved as they are made
The system SHALL save the marks and candidates with the run when they change, in a form from which every cue's speaker and the list of turns (speaker, first and last cue, start and end time taken from the cues, and whether it is skipped) can be derived. Changing the marks of a run that has an analysis SHALL discard that analysis, after the user has been asked to confirm; the confirmation SHALL be on the screen wherever the user has scrolled to, so that the user cannot miss it.

#### Scenario: Save after a mark
- **WHEN** the user marks a turn start
- **THEN** the page shows that the assignment was saved, and reopening the run shows the same turns

#### Scenario: Changing a run with an analysis
- **WHEN** the user changes a mark of a run whose analysis is done
- **THEN** the page asks for confirmation in a bar fixed at the bottom of the window, also when the banner clicked is far from the top of the page, and after the user confirms, the analysis result is discarded and the analysis step is pending

#### Scenario: Declined
- **WHEN** the user declines the confirmation
- **THEN** the mark is not changed and the analysis is kept
