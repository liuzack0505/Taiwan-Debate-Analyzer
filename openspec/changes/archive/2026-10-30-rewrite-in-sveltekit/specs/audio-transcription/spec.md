## MODIFIED Requirements

### Requirement: Progress reporting
The system SHALL report progress for the audio download and for the transcription (chunks done of chunks in total) so the client can show it, because transcription of a long video may take minutes. The progress SHALL be read from the server's progress report for the run, not from a response that stays open.

#### Scenario: Long video
- **WHEN** a multi-hour video is being transcribed
- **THEN** the client receives progress updates for the download and for every finished chunk, and the request is not dropped by a timeout

#### Scenario: Progress after the page is reloaded
- **WHEN** the page is reloaded while a video is being transcribed
- **THEN** the page shows the current phase and chunk counts again from the server's report

### Requirement: Failure reporting
If audio cannot be downloaded or transcribed (unavailable video, a chunk that keeps failing, a refused or unreachable service), the system SHALL record the transcript step as failed with a message that says which step failed and the error, and the page SHALL show that message.

#### Scenario: Unsupported platform
- **WHEN** the audio downloader binary does not exist for the platform
- **THEN** the transcript step fails with a message that audio cannot be downloaded here

#### Scenario: Unavailable video
- **WHEN** the video cannot be downloaded
- **THEN** the transcript step fails with a message that the audio could not be downloaded and the reason

#### Scenario: Service error
- **WHEN** the transcription service refuses a request
- **THEN** the transcript step fails with a message that includes the service's error
