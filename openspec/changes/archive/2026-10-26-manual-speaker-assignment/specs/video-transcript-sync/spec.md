## MODIFIED Requirements

### Requirement: Sentence click seeks the video
Clicking a transcript sentence's timestamp SHALL move the video to that sentence's start time and start playback. When speakers cannot be edited (the built-in sample, or before the speaker step is done), clicking the sentence text SHALL do the same. When speakers can be edited, clicking the sentence text SHALL open the speaker list for that sentence and SHALL NOT move the video.

#### Scenario: Click sentence text
- **WHEN** the user clicks the text of a sentence while speakers can be edited
- **THEN** the speaker list for that sentence opens and the video does not move

#### Scenario: Click sentence timestamp
- **WHEN** the user clicks the timestamp of a sentence
- **THEN** the video seeks to that sentence's start, plays, and that sentence becomes the current sentence

#### Scenario: Click sentence text when speakers cannot be edited
- **WHEN** the user clicks the text of a sentence in the built-in sample
- **THEN** the video seeks to that sentence's start, plays, and that sentence becomes the current sentence
