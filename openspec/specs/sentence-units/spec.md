# sentence-units Specification

## Purpose
Cut the transcript into the sentence units that Jev classifies and the report shows: Jev finds the sentence ends (and predicts the punctuation for display) for every cue, a fixed rule turns them into units of one speaker, and each unit is one row everywhere, classified with its neighbors as context.

## Requirements

### Requirement: Sentence ends are found by Jev
The system SHALL decide where sentences end by asking Jev, for every transcript cue, whether a sentence ends right after it, giving Jev the 3 cues before and the 2 cues after, and SHALL NOT use transcript punctuation to cut sentences. It SHALL save the probability for each cue with the analysis.

#### Scenario: Transcript without punctuation
- **WHEN** a transcript has no punctuation and no pauses between cues
- **THEN** its cues are cut into units at the places Jev marks as sentence ends, not at a fixed length

#### Scenario: One answer per cue
- **WHEN** an analysis starts on a transcript of 2,078 cues
- **THEN** Jev is asked once per cue, and the 2,078 probabilities are saved in the analysis

#### Scenario: Continuing
- **WHEN** a partial analysis is continued
- **THEN** the saved probabilities are reused and Jev is not asked for the ends again

### Requirement: Units are cut by a fixed rule
A unit SHALL end after a cue when the sentence-end probability is at least 0.7 and the unit has at least 40 characters, or when the speaker changes. A unit SHALL NOT be longer than 70 characters: when it reaches 70, it ends at the cue with the highest probability since it passed 40 characters, or at the current cue if there is none. A unit SHALL never contain cues of two speakers. Each cue's text SHALL appear in exactly one unit.

#### Scenario: High probability on a short unit
- **WHEN** a cue has probability 0.9 but the unit is only 20 characters long
- **THEN** the unit continues into the next cue

#### Scenario: High probability on a long enough unit
- **WHEN** a cue has probability 0.8 and the unit has 45 characters
- **THEN** the unit ends after that cue

#### Scenario: No end for a long time
- **WHEN** a unit reaches 70 characters without any cue at or above 0.7
- **THEN** it ends at the cue with the highest probability since the unit passed 12 characters

#### Scenario: Speaker change
- **WHEN** the next cue belongs to a different speaker
- **THEN** the unit ends, whatever its length or probability

### Requirement: Jev predicts the punctuation after each cue
In the same step that finds the sentence ends, the system SHALL ask Jev which punctuation mark, if any, follows each cue (none, comma, enumeration comma 、, period or question mark) and SHALL save the marks with the analysis. The results table and the quotes SHALL show a unit's text with each cue's mark after the cue, and the transcript list SHALL show each cue's mark after its text when the run has an analysis.

#### Scenario: Reading a long unit
- **WHEN** a unit is made of four cues and Jev predicted a comma after the first and a period after the last
- **THEN** the results show the cue texts with "，" after the first and "。" after the last

#### Scenario: No analysis yet
- **WHEN** a run has no saved marks
- **THEN** the transcript list shows the cue texts without added marks

### Requirement: Punctuation marks are display only
The punctuation marks SHALL NOT change the unit boundaries, the unit ids, the saved text of a unit or what is sent to Jev for classification.

#### Scenario: Marks do not change units
- **WHEN** the marks are different but the sentence-end probabilities are the same
- **THEN** the units have the same ids and text

### Requirement: A unit is one row everywhere
Each unit SHALL appear as a single row, with its combined text, in the results table, the quotes, the exports and the response links. It SHALL start at the start of its first cue and end at the end of its last cue, and following a unit's time link SHALL play from the start of its first cue.

#### Scenario: Results table
- **WHEN** a unit is made of four cues
- **THEN** the table shows one row for it, with the combined text and the time of the first cue

#### Scenario: Seeking
- **WHEN** the user clicks the time of a unit
- **THEN** the video plays from where its first cue begins

#### Scenario: Export
- **WHEN** the analysis is exported
- **THEN** a unit is one record with the combined text and the start time of its first cue

### Requirement: Units are classified with context on both sides
Each unit SHALL be classified together with the up to 4 units before it and the up to 2 units after it, and the classification question SHALL say that a unit may be part of a longer remark that is to be understood from its neighbors while only the unit itself is judged.

#### Scenario: Context after
- **WHEN** a unit is sent for classification and two units follow it
- **THEN** the request includes those two following units as context

#### Scenario: End of the transcript
- **WHEN** a unit is the last one of the transcript
- **THEN** it is sent with no following context and the classification still works

### Requirement: The cut limits are adjustable
The probability threshold, the minimum unit length and the maximum unit length SHALL be named constants, so they can be tuned in one place, and because the probabilities are saved a different value SHALL NOT need new Jev requests for the ends.

#### Scenario: Tuning
- **WHEN** a limit is changed in one place
- **THEN** every part of the system that builds units uses the new value

### Requirement: Without Jev the old builder is used
When no Jev key is configured (mock mode), the system SHALL build sentences with the first version (punctuation and pauses) and record that version with the analysis.

#### Scenario: Mock mode
- **WHEN** the analysis runs without a Jev key
- **THEN** no sentence-end request is made and the analysis is recorded as the first version
