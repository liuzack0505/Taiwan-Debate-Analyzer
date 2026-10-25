## ADDED Requirements

### Requirement: Whisper as last-resort source
When no caption source yields cues for a video, the system SHALL transcribe the video's audio and return the result as the transcript, without requiring user confirmation.

#### Scenario: Video without captions
- **WHEN** a transcript is requested for a public video that has no captions
- **THEN** the system transcribes the audio and returns cues with `via` set to `whisper` and `auto` true

#### Scenario: Captions exist
- **WHEN** any caption source returns cues
- **THEN** audio transcription is not started

### Requirement: Same cue format
Transcribed cues SHALL have `start` and `end` in seconds and non-empty `text`, ordered by time with no cue ending after the next begins, matching caption results.

#### Scenario: Downstream compatibility
- **WHEN** the transcript is passed to analysis
- **THEN** it is handled identically to a caption-based transcript

### Requirement: Chinese-first language handling
The system SHALL transcribe in Traditional or Simplified Chinese when the audio is Chinese, and SHALL otherwise use the detected language.

#### Scenario: Chinese debate audio
- **WHEN** the audio is Mandarin speech
- **THEN** the cue text is Chinese characters

### Requirement: No manual installation
The system SHALL need only `npm install` plus automatic one-time downloads of required helper binaries and the model; it SHALL NOT require users to install ffmpeg, yt-dlp, Python, or Whisper separately.

#### Scenario: First run
- **WHEN** audio transcription runs for the first time and the model is not cached
- **THEN** the helper binary and model are downloaded automatically, progress is reported, and transcription continues

#### Scenario: Offline after first run
- **WHEN** the model is cached
- **THEN** no model download occurs

### Requirement: Progress reporting
The system SHALL report progress for audio download, model download, and transcription so the client can show it, because transcription may take minutes.

#### Scenario: Long video
- **WHEN** a multi-hour video is being transcribed
- **THEN** the client receives progress updates and the request is not dropped by a timeout

### Requirement: Failure reporting
If audio cannot be downloaded or transcribed (unavailable video, unsupported platform, model download failure), the system SHALL fail with status 502 and a message that includes the earlier caption errors and the transcription error.

#### Scenario: Unsupported platform
- **WHEN** the platform has no Whisper binary
- **THEN** the request fails with the caption errors plus a message that audio transcription is unsupported here, and suggests pasting a transcript
