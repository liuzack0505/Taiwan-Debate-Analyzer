## ADDED Requirements

### Requirement: The video's audio is transcribed in the cloud
The system SHALL transcribe the audio of the video with the cloud speech model `microsoft/mai-transcribe-2` through OpenRouter, in Chinese, and SHALL obtain from each request the text with its punctuation and a start and end time for every character. The model name SHALL be configurable through the environment, with this model as the default. The system SHALL NOT transcribe audio on the local machine.

#### Scenario: Video without a reference transcript
- **WHEN** a transcript is requested for a public video and no reference transcript is given
- **THEN** the audio is transcribed in the cloud and the result has punctuated text with per-character times

#### Scenario: Debate-length video
- **WHEN** a 96-minute video is transcribed
- **THEN** the whole video is covered by consecutive requests and the characters keep their time in the video, not in their request

#### Scenario: Model chosen by the user
- **WHEN** the model name is set in the environment
- **THEN** that model is used for every request

### Requirement: Audio is sent in chunks cut at quiet points
Because each request has a short time limit, the system SHALL send the audio in chunks of about 2 minutes and SHALL choose each chunk boundary at a quiet point near the target length, so that a word or sentence is not cut in the middle when avoidable. When no quiet point can be found, the chunk SHALL end at the target length.

#### Scenario: Quiet point near the target
- **WHEN** the speaker pauses 1.5 seconds around the 2-minute mark
- **THEN** the chunk ends in that pause

#### Scenario: Continuous speech
- **WHEN** there is no pause near the target length
- **THEN** the chunk ends at the target length and transcription continues with the next chunk

### Requirement: Chinese text is delivered in Traditional characters
The system SHALL convert the Chinese text returned by the speech model to Traditional characters before it is used, with no more than about 0.5% Simplified-only characters over a debate-length recording, and SHALL keep each character's time attached to its converted text.

#### Scenario: Simplified output
- **WHEN** the model returns 「我们将会失去所有的一切」
- **THEN** the cue text is 「我們將會失去所有的一切」

#### Scenario: Timing after conversion
- **WHEN** the text of a cue is converted
- **THEN** the cue still starts and ends at the times of its own characters

### Requirement: Failed requests are retried
The system SHALL retry a transcription request that fails with a rate limit or a server error a few times with a growing wait, and SHALL fail the transcription only when a chunk still fails after the retries.

#### Scenario: Rate limit
- **WHEN** a request answers with a rate-limit error once and then succeeds
- **THEN** the transcription continues and the chunk is not missing

#### Scenario: Chunk keeps failing
- **WHEN** a chunk fails after every retry
- **THEN** the transcription fails with a message that names the chunk's time range and the error

### Requirement: The audio is sent to an external service
The system SHALL tell the user, where the source is entered, that the audio of the video is sent to the speech model's provider through OpenRouter.

#### Scenario: Source form
- **WHEN** the user opens the source form
- **THEN** the page states that the audio is sent to an external service for transcription

## MODIFIED Requirements

### Requirement: Same cue format
Transcribed cues SHALL have `start` and `end` in seconds and non-empty `text` that ends with its punctuation mark when it has one, ordered by time with no cue ending after the next begins, the same format as the cues of a reference transcript.

#### Scenario: Downstream compatibility
- **WHEN** the transcript is passed to the speaker step and the analysis
- **THEN** it is handled identically whether its text came from the cloud transcript or from a reference transcript

### Requirement: No manual installation
The system SHALL need only `npm install` plus an automatic one-time download of the audio downloader binary; it SHALL NOT require users to install ffmpeg, yt-dlp, Python or any speech model separately, and SHALL NOT download a speech model.

#### Scenario: First run
- **WHEN** audio is needed for the first time and the downloader binary is not cached
- **THEN** the binary is downloaded automatically, progress is reported, and the work continues

#### Scenario: Offline after first run
- **WHEN** the downloader binary is cached
- **THEN** it is not downloaded again

### Requirement: Progress reporting
The system SHALL report progress for the audio download and for the transcription (chunks done of chunks in total) so the client can show it, because transcription of a long video may take minutes.

#### Scenario: Long video
- **WHEN** a multi-hour video is being transcribed
- **THEN** the client receives progress updates for the download and for every finished chunk, and the request is not dropped by a timeout

### Requirement: Failure reporting
If audio cannot be downloaded or transcribed (unavailable video, a chunk that keeps failing, a refused or unreachable service), the system SHALL fail with status 502 and a message that says which step failed and the error.

#### Scenario: Unsupported platform
- **WHEN** the audio downloader binary does not exist for the platform
- **THEN** the request fails with a message that audio cannot be downloaded here

#### Scenario: Unavailable video
- **WHEN** the video cannot be downloaded
- **THEN** the request fails with a message that the audio could not be downloaded and the reason

#### Scenario: Service error
- **WHEN** the transcription service refuses a request
- **THEN** the request fails with a message that includes the service's error

### Requirement: Known candidate names are passed to the speech recognizer
The system SHALL send the names of the candidates and the moderator that the user confirmed on the source form to the speech model as a keyword list with every request, so that those names are more likely to be written correctly. The list SHALL hold at most 30 distinct names and nothing else (no free text, no captions, no general vocabulary), and when the confirmed list is empty the transcription SHALL proceed without a list. If the service refuses a request that carries the list, the system SHALL send that chunk again without it.

#### Scenario: Names known before transcription
- **WHEN** the user confirmed three candidates and the host
- **THEN** each request carries those four names as keywords, and the transcript is not changed otherwise

#### Scenario: Names unknown
- **WHEN** the confirmed list is empty
- **THEN** transcription runs without a keyword list and still completes

#### Scenario: Long name lists
- **WHEN** more than 30 names are confirmed
- **THEN** only the first 30 distinct names are sent and transcription is unaffected

#### Scenario: Service refuses the list
- **WHEN** a request with the keyword list is refused by the service
- **THEN** that chunk is sent again without the list and the transcription continues

## REMOVED Requirements

### Requirement: Whisper as last-resort source
**Reason**: Transcription is now always done by the cloud speech model; there are no caption sources before it and no local model.
**Migration**: See "The video's audio is transcribed in the cloud" and the `transcript-source` capability.

### Requirement: Chinese-first language handling
**Reason**: It described choosing a local Taiwanese-Mandarin model and a general model by language.
**Migration**: See "The video's audio is transcribed in the cloud" and "Chinese text is delivered in Traditional characters".

### Requirement: The downloaded model is verified
**Reason**: No speech model is downloaded any more.
**Migration**: None.

### Requirement: Transcription runs on the best available GPU
**Reason**: Transcription no longer runs on the local machine.
**Migration**: None.

### Requirement: The GPU is optional, not required
**Reason**: Transcription no longer runs on the local machine.
**Migration**: None.

### Requirement: The device used is reported
**Reason**: Transcription no longer runs on the local machine.
**Migration**: None.

### Requirement: Speed-ups do not change the transcript
**Reason**: It governed local inference settings, which are removed.
**Migration**: None.

### Requirement: Model loading overlaps audio preparation
**Reason**: There is no local model to load.
**Migration**: None.
