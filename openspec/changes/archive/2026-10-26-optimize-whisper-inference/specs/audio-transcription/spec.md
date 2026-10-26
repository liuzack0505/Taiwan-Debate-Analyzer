## ADDED Requirements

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
