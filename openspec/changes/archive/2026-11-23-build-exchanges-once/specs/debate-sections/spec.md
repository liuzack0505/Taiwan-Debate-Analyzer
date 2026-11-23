# Spec Delta

## MODIFIED Requirements

### Requirement: A kind change keeps the analysis
Changing the kind of a turn SHALL NOT discard the units or the labels of the analysis and SHALL NOT ask for a confirmation. The statistics by section SHALL use the current sections at once. The exchanges, the verdicts and the points SHALL NOT change, because they do not read the kind of a section.

#### Scenario: A kind changed after the analysis
- **WHEN** the user changes a turn from statement to cross-examination after the analysis is done
- **THEN** no confirmation is shown, the analysis step stays done, and the statistics of the cross-examination sections include that turn

## REMOVED Requirements

### Requirement: Reply results made with other sections are marked as out of date
**Reason**: No reply result reads the kind of a section.
**Migration**: None. The analysis does not save the sections.
