## MODIFIED Requirements

### Requirement: Candidates are found automatically
The system SHALL identify the candidates itself by reading the video's title and description when the source is entered, and the user SHALL confirm or edit the list before transcription starts. The speaker step SHALL reuse the confirmed candidates without asking the model again; only when the confirmed list is empty SHALL it try to identify them from the opening of the transcript. When it finds none, the speaker step SHALL still complete with no candidates so that the user can add them.

#### Scenario: Names in the title or description
- **WHEN** the description lists "侯友宜先生", "賴清德先生" and "柯文哲先生"
- **THEN** those three candidates are identified when the URL is entered, before the audio is transcribed

#### Scenario: Names only in the transcript opening
- **WHEN** the confirmed list is empty because the title and description name nobody, and the host introduces the candidates at the start
- **THEN** the speaker step identifies the candidates from the opening of the transcript

#### Scenario: No candidates found
- **WHEN** neither source names a candidate
- **THEN** the speaker step completes with no candidates and the page tells the user to add them

#### Scenario: No invented names
- **WHEN** the model proposes a candidate whose name is not in the text it was read from
- **THEN** that candidate is discarded

#### Scenario: Honorifics and numbers
- **WHEN** the text says "侯友宜先生" and gives no ballot number
- **THEN** the candidate is "侯友宜" with no number, and ballot numbers are used only when the text states them

#### Scenario: Candidates are shown
- **WHEN** the candidates have been identified
- **THEN** the page lists them, each with a color badge, and uses the same colors for their turns

#### Scenario: Confirmed list is reused
- **WHEN** the user confirmed a candidate list before transcription
- **THEN** the speaker step uses exactly that list, with the user's edits, and makes no model call to find candidates
