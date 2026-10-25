# analysis-runs Specification

## Purpose
Record every analysis as a UUID-named run on the local filesystem with a result and a state for each of its three steps, list the runs, and let the user reopen a run or continue it from a failed or unfinished step.

## Requirements

### Requirement: Each analysis is a run with its own folder
The system SHALL create a new run, identified by a UUID, whenever the user loads a transcript from a YouTube URL, pasted text or the built-in sample, and SHALL store everything about that run in its own folder named by that UUID under the project's `data` directory.

#### Scenario: New run per load
- **WHEN** the user loads a transcript
- **THEN** a folder `data/<uuid>/` exists for it, with a UUID not used by any other run

#### Scenario: Repeating a step keeps the run
- **WHEN** the user re-splits the speakers or re-runs the analysis of an open run
- **THEN** the same run folder is updated instead of a new run being created

### Requirement: Three recorded steps
A run SHALL have three steps: fetching the transcript, splitting speakers with name correction, and the Jev category analysis. Each step's result SHALL be written to the run folder when the step finishes, and each step SHALL have a recorded state of pending, running, done or failed, with start and finish times and, for a failed step, the error message.

#### Scenario: Transcript step result saved
- **WHEN** a transcript has been fetched
- **THEN** the run folder contains the cues and source information, and the transcript step is done

#### Scenario: Speaker step result saved
- **WHEN** the speaker split finishes
- **THEN** the run folder contains the speaker labels, the name corrections applied, the model used and the candidates used, and the speaker step is done

#### Scenario: Analysis step result saved
- **WHEN** the Jev analysis finishes
- **THEN** the run folder contains the labels, response links, manual overrides and model/token information, and the analysis step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

### Requirement: Later steps are reset when an earlier one is redone
When a step is completed again, the system SHALL discard the saved result of every later step of that run and mark those steps pending.

#### Scenario: Re-split
- **WHEN** the speaker step of a run with a finished analysis is completed again
- **THEN** the analysis result is removed and the analysis step is pending

### Requirement: Interrupted steps
When the server starts, any step still recorded as running SHALL be marked failed with an interruption message.

#### Scenario: Server killed mid-split
- **WHEN** the server is restarted after being stopped during a speaker split
- **THEN** that run's speaker step shows failed (interrupted) and can be started again

### Requirement: Run list with current states
The UI SHALL show a list of recorded runs, newest first, each with its source or title, creation time and the current state of its three steps. The state of a step that is running in the open run SHALL be visible while it runs.

#### Scenario: Viewing past runs
- **WHEN** the user opens the page
- **THEN** every recorded run is listed with its three step states

#### Scenario: Live state
- **WHEN** a step of the open run is running, finishes or fails
- **THEN** the displayed state of that step changes accordingly without a page reload

### Requirement: Reopen and resume
The user SHALL be able to open any recorded run to see its saved results, and for a run whose next step is pending or failed, to continue from that step without repeating the steps that are done.

#### Scenario: Reopen a finished run
- **WHEN** the user opens a run whose three steps are done
- **THEN** the transcript, speakers, corrections and analysis results are shown as they were saved, without any model or network call

#### Scenario: Resume after failed split
- **WHEN** the user opens a run whose transcript step is done and speaker step failed
- **THEN** a control continues from the speaker step using the saved transcript and the transcript is not fetched again

### Requirement: Safe storage
The system SHALL accept only well-formed UUIDs as run identifiers, SHALL NOT read or write outside the data directory, SHALL write each file atomically so a crash cannot leave a half-written result, and SHALL skip, rather than fail on, a run folder whose files are unreadable.

#### Scenario: Path traversal attempt
- **WHEN** a request names a run id such as `../server.js`
- **THEN** it is rejected and no file outside `data/` is touched

#### Scenario: Corrupt run
- **WHEN** one run's `run.json` is not valid JSON
- **THEN** the run list still loads and omits or flags that run

### Requirement: Recorded data stays local
The `data` directory SHALL be excluded from version control.

#### Scenario: Ignored by git
- **WHEN** runs exist under `data/`
- **THEN** git does not list them as untracked files
