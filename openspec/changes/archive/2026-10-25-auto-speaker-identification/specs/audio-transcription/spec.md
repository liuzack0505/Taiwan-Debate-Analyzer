## ADDED Requirements

### Requirement: Known candidate names are passed to the speech recognizer
When the system already knows the names of the people expected in the video (from the title and description), it SHALL give them to the speech recognizer as a short hint, so that those names are written correctly in the transcript. The hint SHALL be short enough for the recognizer's prompt limit, and when no names are known the transcription SHALL proceed as before.

#### Scenario: Names known before transcription
- **WHEN** the description names three candidates and the host and a video has no captions
- **THEN** the speech recognizer is given those names, and the transcript spells them as in the description

#### Scenario: Names unknown
- **WHEN** no names could be read from the video information
- **THEN** transcription runs without a name hint and still completes

#### Scenario: Long name lists
- **WHEN** more names are available than the hint can hold
- **THEN** only the first few that fit are passed and transcription is unaffected
