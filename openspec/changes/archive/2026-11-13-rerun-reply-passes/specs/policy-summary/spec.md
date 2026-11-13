## MODIFIED Requirements

### Requirement: Earlier steps are not redone while the summary runs
While a run's summary step is running, the system SHALL refuse to start the analysis again or to save a changed speaker assignment for that run, and SHALL tell the user to cancel the summary first. When an earlier step is completed again after the summary has finished, the summary SHALL be discarded with the other later results, except when the analysis classified no unit (only the reply passes were done again) or when only the kinds of the turns changed, because the summary uses only the labels and the user's categories.

#### Scenario: Restarting the analysis during a summary
- **WHEN** the user restarts the analysis while the summary runs
- **THEN** the request is refused and the summary keeps running

#### Scenario: Changing the speakers during a summary
- **WHEN** the user changes the speaker assignment while the summary runs
- **THEN** the change is refused and nothing is saved

#### Scenario: Redoing the analysis afterwards
- **WHEN** the user restarts the analysis after the summary has finished
- **THEN** the summary is removed and the summary step is pending

#### Scenario: Only the reply passes afterwards
- **WHEN** the user does only the reply passes again after the summary has finished
- **THEN** the summary and its step state stay
