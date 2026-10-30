## MODIFIED Requirements

### Requirement: Each analysis is a run with its own folder
The system SHALL create a new run, identified by a UUID, whenever the user loads a transcript from a YouTube URL (with or without a reference transcript) or the built-in sample, and SHALL store everything about that run in its own folder named by that UUID under the project's `data` directory. A run made from pasted text before this source form existed SHALL still be listed and opened.

#### Scenario: New run per load
- **WHEN** the user loads a transcript
- **THEN** a folder `data/<uuid>/` exists for it, with a UUID not used by any other run

#### Scenario: Repeating a step keeps the run
- **WHEN** the user re-splits the speakers or re-runs the analysis of an open run
- **THEN** the same run folder is updated instead of a new run being created

#### Scenario: Reference transcript is kept
- **WHEN** the user loads a video with a reference transcript
- **THEN** the run folder records that a reference was used, and reopening the run does not need the reference again

### Requirement: A saved analysis keeps its sentence units
The system SHALL record in each saved analysis the version of the sentence units its labels were built for and, for the version that used Jev's sentence ends, those probabilities, and SHALL rebuild the sentences of a saved analysis from them when it is reopened, continued or corrected, so its labels stay attached to the same text. An analysis saved before versions existed SHALL be treated as the first version. A new or restarted analysis SHALL use the current version (units cut at strong punctuation), which needs no sentence-end probabilities and makes no request to Jev for sentence ends, and SHALL be refused for a transcript that has no sentence punctuation.

#### Scenario: Reopening an old analysis
- **WHEN** the user reopens a run whose analysis was saved with the first or the Jev-based version
- **THEN** the results show the same sentences and labels as before, and none of the labels moves to a different sentence

#### Scenario: Continuing an old partial analysis
- **WHEN** the user continues a partial analysis saved with an older version
- **THEN** it is continued with that version and its saved probabilities, and is not refused as a mismatch

#### Scenario: New analysis
- **WHEN** the user runs an analysis on a run that has none
- **THEN** it uses the current version and records the version, without asking Jev for sentence ends

#### Scenario: Re-running
- **WHEN** the user restarts an analysis that was saved with an older version
- **THEN** the old labels are discarded and the new analysis uses the current version

#### Scenario: Transcript without punctuation
- **WHEN** the user starts a new analysis on a run whose transcript has no sentence punctuation, such as a run made before punctuated transcripts
- **THEN** the request is refused with a message to load the video again through the source form, nothing is changed, and an older partial analysis of that run can still be continued

#### Scenario: Same units in the browser and on the server
- **WHEN** the page rebuilds the sentences of a saved analysis
- **THEN** they have the same ids and text as the units the server classified
