## ADDED Requirements

### Requirement: The turn points are saved as they are made
The system SHALL save the marks and candidates with the run when they change, in a form from which every cue's speaker and the list of turns (speaker, first and last cue, start and end time taken from the cues, and whether it is skipped) can be derived. Changing the marks of a run that has an analysis SHALL discard that analysis, after the user has been asked to confirm.

#### Scenario: Save after a mark
- **WHEN** the user marks a turn start
- **THEN** the page shows that the assignment was saved, and reopening the run shows the same turns

#### Scenario: Changing a run with an analysis
- **WHEN** the user changes a mark of a run whose analysis is done
- **THEN** the page asks for confirmation, and after the user confirms, the analysis result is discarded and the analysis step is pending

#### Scenario: Declined
- **WHEN** the user declines the confirmation
- **THEN** the mark is not changed and the analysis is kept

## REMOVED Requirements

### Requirement: The assignment is saved as it is made
**Reason**: Replaced by "The turn points are saved as they are made", the same requirement without the scenario "Run saved before this change", which promised that speakers of the earlier automatic split are converted to turn points. AGENT.md: no compatibility code for old runs. (OpenSpec does not let a MODIFIED requirement drop a scenario, so the requirement is replaced.)
**Migration**: Nothing changes for new runs. For an old run, make a new run.
