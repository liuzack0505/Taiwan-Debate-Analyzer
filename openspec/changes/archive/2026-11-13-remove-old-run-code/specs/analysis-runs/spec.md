## ADDED Requirements

### Requirement: Manual corrections do not replace the analysis and unknown fields are refused
The system SHALL save the user's manual corrections through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction SHALL cover the category, topic, target, defense method, speech act, parent or follow-up kind of a unit, or the answered value or type of non-reply of a question for a candidate. A correction that equals the model's value SHALL NOT be kept. A correction with an unknown field or value SHALL be rejected.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a detail
- **WHEN** the user changes the target, the topic, the defense method or the speech act of a unit
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a link or a judgment
- **WHEN** the user changes the parent of a unit, the answered value or the type of non-reply of a question, or the follow-up kind of a unit
- **THEN** the correction is saved in the run and the saved model values are unchanged

#### Scenario: Value that does not exist
- **WHEN** a request carries a field that the system does not know, such as the removed evidence field, or a topic, defense method, target, speech act, type of non-reply or other value that the system does not know, or a parent that is not an earlier unit by another speaker
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged

### Requirement: A saved analysis keeps its units
Each saved analysis SHALL record its unit version (version 4) and the grouping of every turn into units. The system SHALL rebuild the units of a saved analysis from that grouping when it is reopened, continued, corrected, summarized or published, so its labels stay on the same text. It SHALL NOT rebuild the units of other versions: an analysis that has no grouping SHALL NOT be continued, and its reply passes SHALL NOT be done again alone.

#### Scenario: Continuing a partial analysis
- **WHEN** the user continues a partial analysis
- **THEN** it rebuilds the units from the saved grouping, keeps every saved label on the same unit, and does not ask for the grouping again

#### Scenario: Analysis without a grouping
- **WHEN** the user continues an analysis whose file has no grouping, or asks to do only its reply passes again
- **THEN** the request is refused with a message to start the analysis, and nothing is changed

#### Scenario: Same units in the browser and on the server
- **WHEN** the page rebuilds the units of a saved analysis
- **THEN** they have the same ids and text as the units the server classified

### Requirement: A new analysis uses version 4 units
A new or restarted analysis SHALL use version 4: the units of the unit step, made per turn from the sentences cut at strong punctuation. It SHALL make no request to Jev for sentence ends, and SHALL be refused for a transcript that has no sentence punctuation.

#### Scenario: New analysis
- **WHEN** the user runs an analysis on a run that has none
- **THEN** it uses version 4, saves the grouping of every turn before classifying, and records the version, without asking Jev for sentence ends

#### Scenario: Re-running
- **WHEN** the user restarts an analysis
- **THEN** the old labels are discarded and the new analysis takes the grouping of the unit step

#### Scenario: Transcript without punctuation
- **WHEN** the user starts a new analysis on a run whose transcript has no sentence punctuation
- **THEN** the request is refused with a message to load the video again through the source form, and nothing is changed

## REMOVED Requirements

### Requirement: Manual corrections do not replace the analysis
**Reason**: Replaced by "Manual corrections do not replace the analysis and unknown fields are refused", the same requirement, which now also refuses unknown fields, without the scenario "Old evidence correction", which promised that saved corrections of the removed evidence field are ignored. AGENT.md: no compatibility code for old runs. (OpenSpec does not let a MODIFIED requirement drop a scenario, so the requirement is replaced.)
**Migration**: Nothing changes for new runs. For an old run, make a new run.

### Requirement: A saved analysis keeps its sentence units
**Reason**: Replaced by "A saved analysis keeps its units" and "A new analysis uses version 4 units", the same rules without the scenarios "Reopening an old analysis" and "Continuing an old partial analysis", which promised that analyses of units versions 1 to 3 are rebuilt and continued. AGENT.md: no compatibility code for old runs. (OpenSpec does not let a MODIFIED requirement drop a scenario, so the requirement is replaced.)
**Migration**: Nothing changes for new runs. For an old run, make a new run.
