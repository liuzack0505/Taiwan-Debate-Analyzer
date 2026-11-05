# Spec Delta

## MODIFIED Requirements

### Requirement: Manual corrections do not replace the analysis
The system SHALL save the user's manual corrections of the category, the topic, the target, the defense method, the speech act and the parent of a unit, the answered value and the type of non-reply of a question for a candidate, and the follow-up kind of a unit, through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction that equals the model's value SHALL NOT be kept. Saved corrections of the old evidence field SHALL be ignored, not rejected.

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
- **WHEN** a request carries a topic, defense method, target, speech act, type of non-reply or other value that the system does not know, or a parent that is not an earlier unit by another speaker
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged

#### Scenario: Old evidence correction
- **WHEN** a run was saved with a correction of the evidence of a sentence
- **THEN** the run opens, the old correction is not used, and no error is shown

### Requirement: A saved analysis keeps its sentence units
The system SHALL record in each saved analysis the version of the sentence units its labels were built for and, for the version that used Jev's sentence ends, those probabilities, and for version 4 the grouping of every turn into units, and SHALL rebuild the units of a saved analysis from them when it is reopened, continued or corrected, so its labels stay attached to the same text. An analysis saved before versions existed SHALL be treated as the first version. A new or restarted analysis SHALL use the current version (version 4: units made per turn from the sentences cut at strong punctuation), which makes no request to Jev for sentence ends, and SHALL be refused for a transcript that has no sentence punctuation.

#### Scenario: Reopening an old analysis
- **WHEN** the user reopens a run whose analysis was saved with the first, the Jev-based or the third version
- **THEN** the results show the same sentences and labels as before, and none of the labels moves to a different sentence

#### Scenario: Continuing an old partial analysis
- **WHEN** the user continues a partial analysis saved with an older version
- **THEN** it is continued with that version and its saved data, and is not refused as a mismatch

#### Scenario: New analysis
- **WHEN** the user runs an analysis on a run that has none
- **THEN** it uses version 4, saves the grouping of every turn before classifying, and records the version, without asking Jev for sentence ends

#### Scenario: Re-running
- **WHEN** the user restarts an analysis that was saved with an older version
- **THEN** the old labels are discarded and the new analysis uses version 4

#### Scenario: Transcript without punctuation
- **WHEN** the user starts a new analysis on a run whose transcript has no sentence punctuation, such as a run made before punctuated transcripts
- **THEN** the request is refused with a message to load the video again through the source form, nothing is changed, and an older partial analysis of that run can still be continued

#### Scenario: Same units in the browser and on the server
- **WHEN** the page rebuilds the units of a saved analysis
- **THEN** they have the same ids and text as the units the server classified
