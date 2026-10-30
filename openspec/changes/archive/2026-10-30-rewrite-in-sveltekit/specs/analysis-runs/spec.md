## ADDED Requirements

### Requirement: The transcription is a server job independent of the browser
The system SHALL run the transcription of a run on the server as a job, like the analysis. Starting it SHALL create the run and answer at once with the run id; the job SHALL then continue without that request. The page SHALL only start, cancel and read the transcription. Only one transcription SHALL run per run at a time.

#### Scenario: Start answers at once
- **WHEN** the user starts a transcription
- **THEN** the server answers with the new run id before any audio is downloaded, and the run's transcript step is running

#### Scenario: Tab closed during transcription
- **WHEN** the browser tab is closed while a transcription is running
- **THEN** the transcription finishes on the server and saves the transcript, and the transcript step becomes done

#### Scenario: Started twice
- **WHEN** a transcription is started for a run whose transcript step is running
- **THEN** the request is refused with 409 and the running transcription is not changed

### Requirement: Transcription progress is read from the server
While a transcription runs, the server SHALL keep its phase (audio download, chunks, alignment) and counts in memory and report them through the same progress report as the analysis. The page SHALL show it by polling and SHALL load the run when the step is no longer running.

#### Scenario: Reopen during transcription
- **WHEN** the user opens a run whose transcript step is running
- **THEN** the page shows the transcription phase and the chunks done of the total, and shows the transcript when the step is done

### Requirement: Cancel a running transcription
The user SHALL be able to cancel a running transcription. The server SHALL send no further request to the speech service after the cancel and SHALL record the step as failed with "已取消".

#### Scenario: Cancel
- **WHEN** the user cancels while the audio chunks are being transcribed
- **THEN** no further chunk is sent, the transcript step is failed "已取消", and it can be started again

## MODIFIED Requirements

### Requirement: Reopen and resume
The user SHALL be able to open any recorded run to see its saved results, and for a run whose next step is pending or failed, to continue from that step without repeating the steps that are done. Each run SHALL have its own address, `/runs/<id>`: opening a run SHALL show that address, and loading that address SHALL open the run.

#### Scenario: Reopen a finished run
- **WHEN** the user opens a run whose three steps are done
- **THEN** the transcript, speakers, any saved corrections and the analysis results are shown as they were saved, without any model or network call

#### Scenario: Resume after failed split
- **WHEN** the user opens a run whose transcript step is done and speaker step failed
- **THEN** a control continues from the speaker step using the saved transcript and the transcript is not fetched again

#### Scenario: Open a run from its address
- **WHEN** the user loads `/runs/<id>` for a recorded run, or reloads the browser while that run is open
- **THEN** that run opens as if it were chosen from the run list

#### Scenario: Opening a run changes the address
- **WHEN** the user opens a run from the run list, or a new run is created
- **THEN** the browser address becomes `/runs/<id>` for that run, and the browser back button returns to the previous address

#### Scenario: Unknown or malformed run address
- **WHEN** the user loads `/runs/<id>` with an id that is not a UUID or is not recorded
- **THEN** the page says that the analysis was not found and shows the run list
