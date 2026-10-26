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

### Requirement: Transcription runs on the best available GPU
On each supported platform (macOS on Apple Silicon, Windows x64) the system SHALL run the speech model on the GPU. On a machine with several GPUs it SHALL prefer the discrete GPU with the most memory, unless the user selects a device with the `WHISPER_GPU_DEVICE` environment variable. It SHALL NOT enable acceleration paths that do not apply to the platform.

#### Scenario: Windows with an integrated and an NVIDIA GPU
- **WHEN** transcription starts on Windows and the machine reports an integrated GPU and a discrete NVIDIA GPU
- **THEN** the NVIDIA GPU is used

#### Scenario: Device chosen by the user
- **WHEN** `WHISPER_GPU_DEVICE` is set to the index of an available device
- **THEN** that device is used instead of the automatic choice

#### Scenario: Invalid device index
- **WHEN** `WHISPER_GPU_DEVICE` does not match any available device
- **THEN** the automatic choice is used and a warning naming the bad value is written to the server console

#### Scenario: macOS
- **WHEN** transcription starts on macOS on Apple Silicon
- **THEN** the Metal GPU is used and no device selection is attempted

### Requirement: The GPU is optional, not required
If the speech model cannot be started on the GPU, the system SHALL retry on the CPU and continue, and SHALL tell the user through the server console and the progress stream that it is running slower. It SHALL fail only if the CPU start also fails.

#### Scenario: GPU initialisation fails
- **WHEN** starting the model on the GPU fails (for example no usable Vulkan driver, or not enough GPU memory)
- **THEN** transcription continues on the CPU, a warning with the original error is logged, and the transcript is still returned

#### Scenario: Both fail
- **WHEN** the model also cannot be started on the CPU
- **THEN** the request fails with the audio-transcription failure message and the error text

### Requirement: The device used is reported
For every transcription the system SHALL write one console line naming the model and the device (or CPU) it runs on, so the user can see whether the GPU was used.

#### Scenario: Normal run
- **WHEN** a transcription starts
- **THEN** one line such as `[whisper] breeze-asr-25 on NVIDIA GeForce RTX 3060 Ti` is logged before the first chunk is transcribed

### Requirement: Speed-ups do not change the transcript
An acceleration setting SHALL be on by default only if, measured on the same audio against the previous default, it is faster and the text agrees with the previous output on at least 99% of characters, with the Simplified-only share still within the existing 0.5% limit. A setting that fails this check SHALL stay off by default.

#### Scenario: Measured on a recorded clip
- **WHEN** the benchmark script is run with the old and the new settings on the same clip
- **THEN** it prints, for each setting, the model load time, the transcription time, the real-time factor and the character agreement with the first setting, and the new one is adopted only if both conditions hold

### Requirement: Model loading overlaps audio preparation
The system SHALL load the speech model while the audio is being downloaded and converted, and SHALL leave no loaded model or temporary files behind if the request is cancelled or fails in the meantime.

#### Scenario: Slow audio download
- **WHEN** a transcription starts and the model file is cached
- **THEN** the model is loaded in parallel with the audio download, and the first chunk starts as soon as both are ready

#### Scenario: Cancelled or failed while loading
- **WHEN** the request is cancelled or the download fails while the model is still loading
- **THEN** the model is released and the temporary directory is removed
