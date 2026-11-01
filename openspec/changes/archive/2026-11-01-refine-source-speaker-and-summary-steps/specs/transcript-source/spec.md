# Spec Delta

## MODIFIED Requirements

### Requirement: The reference transcript can be in any common form
The system SHALL read a reference transcript given as SRT or VTT cues, as lines that start with a time such as `[mm:ss]` or `mm:ss`, or as plain text without any time. A speaker label at the start of a line (the name of a confirmed candidate or of the moderator, with or without a title, followed by a colon) SHALL NOT become part of the transcript text. A colon after any other words SHALL stay in the text.

#### Scenario: SRT or VTT
- **WHEN** the reference is SRT or VTT
- **THEN** its cues keep their start and end times and their text

#### Scenario: Times at the start of lines
- **WHEN** every line starts with a time
- **THEN** each line is a cue starting at that time and ending at the next line's time

#### Scenario: Plain text
- **WHEN** the reference has no times
- **THEN** it is read as text without timing

#### Scenario: Speaker labels
- **WHEN** a line starts with the name of a confirmed candidate or the moderator followed by a colon, such as "賴清德：" or "賴清德先生：", or is only that label
- **THEN** the label is not part of the text

#### Scenario: A colon that is not a speaker label
- **WHEN** a line starts with other words before a colon, such as "好的，請說：" or "賴清德說：", or with a name that is not a confirmed one
- **THEN** the line stays as it is

## ADDED Requirements

### Requirement: A new run keeps its video and title from the start
When a transcription creates a new run, the run SHALL record the video id and the title of the video at once, before the audio is processed, using the title that the candidate search already read when it is available. A reload during the transcription SHALL show them.

#### Scenario: Run created
- **WHEN** a transcription starts for a video whose title is known
- **THEN** the run has the video id and the title while the transcription is still running

#### Scenario: Reload during the transcription
- **WHEN** the user reloads the page of the run during the transcription
- **THEN** the thumbnail and the title are shown
