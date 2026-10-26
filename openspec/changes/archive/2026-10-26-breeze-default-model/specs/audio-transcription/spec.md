## MODIFIED Requirements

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

## ADDED Requirements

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
