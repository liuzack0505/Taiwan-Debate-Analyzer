## ADDED Requirements

### Requirement: A kind change keeps the analysis
Changing the kind of a turn SHALL NOT discard the units or the labels of the analysis and SHALL NOT ask for a confirmation. The statistics by section and the link kinds SHALL use the current sections at once.

#### Scenario: A kind changed after the analysis
- **WHEN** the user changes a turn from statement to cross-examination after the analysis is done
- **THEN** no confirmation is shown, the analysis step stays done, and the statistics of the cross-examination sections include that turn

### Requirement: Reply results made with other sections are marked as out of date
When the current sections differ from the sections that the reply passes of the analysis used, the page SHALL keep showing the old reply results, SHALL tell the user on the analysis step and on the results that the links, the answer judgments and the follow-ups were made with the old sections, and SHALL offer to do only the reply passes again.

#### Scenario: Notice
- **WHEN** a kind changed after the analysis
- **THEN** the analysis step and the results show the out-of-date notice with 「只重做回應分析」

#### Scenario: The kind changed back
- **WHEN** the user changes the kind back to the kind that the reply passes used
- **THEN** the notice goes away

#### Scenario: Redone
- **WHEN** the user does the reply passes again with the new sections
- **THEN** the notice goes away
