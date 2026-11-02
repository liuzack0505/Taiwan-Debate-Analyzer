# Spec Delta

## MODIFIED Requirements

### Requirement: Manual corrections do not replace the analysis
The system SHALL save the user's manual corrections of the category, the topic, the target, the defense method and the evidence of a sentence through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction that equals the model's value SHALL NOT be kept.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a detail
- **WHEN** the user changes the target, the topic, the defense method or the evidence of a sentence
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Value that does not exist
- **WHEN** a request carries a topic, defense method or target that the system does not know
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged
