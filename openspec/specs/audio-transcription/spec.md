# audio-transcription Specification

## Purpose
Produce a timestamped transcript from a video's audio when no captions are available, so every public video can be analyzed without the user finding or pasting a transcript.

## Requirements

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
The system SHALL transcribe Chinese audio with a speech model made for Taiwanese Mandarin and SHALL deliver the Chinese text in Traditional characters, with no more than about 0.5% Simplified-only characters over a debate-length recording. When the audio is not Chinese, the system SHALL use the general model and the detected language.

#### Scenario: Chinese debate audio
- **WHEN** the audio is Mandarin speech
- **THEN** the cue text is Chinese characters in Traditional form, and it is produced by the Taiwanese-Mandarin model

#### Scenario: Non-Chinese audio
- **WHEN** the video is not Chinese
- **THEN** the general model is used with automatic language detection

#### Scenario: Model chosen by the user
- **WHEN** the user sets the `WHISPER_MODEL` environment variable
- **THEN** that model is used for every language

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

### Requirement: The downloaded model is verified
When the system downloads a model whose expected checksum is known, it SHALL verify the file against that checksum before using it, and SHALL delete a file that does not match and fail with a message that names the file.

#### Scenario: Correct file
- **WHEN** the downloaded Chinese model matches its checksum
- **THEN** it is stored in the model cache and used

#### Scenario: Wrong or damaged file
- **WHEN** the downloaded file does not match the expected checksum
- **THEN** the file is removed, nothing is cached, and the request fails with an error that says the downloaded model is not the expected file

#### Scenario: Already cached
- **WHEN** the Chinese model is already in the cache
- **THEN** it is used without downloading again
