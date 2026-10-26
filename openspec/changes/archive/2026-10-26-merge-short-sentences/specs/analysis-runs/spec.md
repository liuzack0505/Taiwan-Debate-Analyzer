## ADDED Requirements

### Requirement: A saved analysis keeps its sentence units
The system SHALL record in each saved analysis the version of the sentence units its labels were built for and, for the Jev-based version, the sentence-end probabilities, and SHALL rebuild the sentences of a saved analysis from them when it is reopened, continued or corrected, so its labels stay attached to the same text. An analysis saved before versions existed SHALL be treated as the first version. A new or restarted analysis SHALL use the current version and ask for new sentence ends.

#### Scenario: Reopening an old analysis
- **WHEN** the user reopens a run whose analysis was saved before sentence ends were found by Jev
- **THEN** the results show the same sentences and labels as before, and none of the labels moves to a different sentence

#### Scenario: Continuing an old partial analysis
- **WHEN** the user continues a partial analysis saved with the first version
- **THEN** it is continued with that version and is not refused as a mismatch

#### Scenario: New analysis
- **WHEN** the user runs an analysis on a run that has none
- **THEN** it finds the sentence ends, uses the current version and records the version and the probabilities

#### Scenario: Re-running
- **WHEN** the user restarts an analysis that was saved with an older version
- **THEN** the old labels are discarded and the new analysis uses the current version

#### Scenario: Same units in the browser and on the server
- **WHEN** the page rebuilds the sentences of a saved analysis
- **THEN** they have the same ids and text as the units the server classified
