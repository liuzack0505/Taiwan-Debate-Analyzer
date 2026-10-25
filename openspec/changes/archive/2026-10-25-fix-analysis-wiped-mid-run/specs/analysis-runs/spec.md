## MODIFIED Requirements

### Requirement: Three recorded steps
A run SHALL have three steps: fetching the transcript, splitting speakers with name correction, and the Jev category analysis. Each step's result SHALL be written to the run folder when the step finishes, except the analysis step, whose partial result is also written after every batch. Each step SHALL have a recorded state of pending, running, done or failed, with start and finish times and, for a failed step, the error message.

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

## ADDED Requirements

### Requirement: The analysis is a server job independent of the browser
The system SHALL run the Jev analysis of a run on the server as a job started by a request and then continued without that request. The job SHALL use the transcript and speaker result saved in the run. Closing the page, reloading it, opening another run, loading a transcript or starting a speaker split in the page SHALL NOT stop, change or cancel a running analysis. The page SHALL only start, cancel and read the analysis.

#### Scenario: Tab closed during analysis
- **WHEN** the browser tab is closed while an analysis is running
- **THEN** the analysis keeps running on the server and finishes and saves its result

#### Scenario: Another run is opened during analysis
- **WHEN** the user opens a different run while an analysis is running
- **THEN** the analysis keeps running, the other run is not changed, and opening the first run again shows its current progress

#### Scenario: Analysis from saved data
- **WHEN** the user starts the analysis of a run whose transcript and speaker steps are done
- **THEN** the server builds the sentences from the saved data, classifies the candidate sentences, saves the result in the run and records the step as done

### Requirement: Progress is visible from any page load
While an analysis runs, the run state SHALL include the phase and how many sentences are classified of how many. The page SHALL show this progress by reading the run state repeatedly, for the open run, and SHALL stop reading when the open run changes.

#### Scenario: Live progress
- **WHEN** an analysis is running for the open run
- **THEN** the page shows the classified count and updates it without a reload

#### Scenario: Reopen while running
- **WHEN** the user opens a run whose analysis is running
- **THEN** the page shows the live progress, not the start button

### Requirement: Partial labels are kept
The server SHALL save the labels after every batch, so that an analysis that is cancelled, fails, or is interrupted by a server stop keeps every label saved so far and records its step as failed with the reason and the labelled and expected counts. The saved partial labels SHALL be shown in the results view with a notice that the analysis is not complete.

#### Scenario: Server killed during analysis
- **WHEN** the server is restarted after being stopped during an analysis
- **THEN** that run's analysis step shows failed (interrupted), the labels of the finished batches are still saved, and the user can continue or restart

#### Scenario: Jev error mid-way
- **WHEN** a batch fails after earlier batches were saved
- **THEN** the step is recorded as failed with the error and the earlier labels are kept

#### Scenario: Partial results shown
- **WHEN** the user opens a run with a failed analysis that has partial labels
- **THEN** the results view shows those labels with a notice of how many sentences are still not analyzed

### Requirement: Cancel a running analysis
The user SHALL be able to cancel a running analysis. The server SHALL stop it after the current Jev calls and keep the partial labels.

#### Scenario: Cancel
- **WHEN** the user cancels a running analysis
- **THEN** the analysis stops, the step is recorded as failed (cancelled) and the saved labels remain

### Requirement: Continue or restart a failed analysis
For a run whose analysis step is failed with partial labels, the user SHALL be able to continue, which classifies only the candidate sentences that have no label, or to restart, which discards the partial labels and classifies all sentences from the first batch. Continue SHALL be refused when the saved labels no longer match the saved transcript and speakers.

#### Scenario: Continue
- **WHEN** the user continues a failed analysis that has labels for 560 of 703 candidate sentences
- **THEN** only the 143 sentences without a label are classified, the links are made for all labels, and the step is done when all 703 have a label

#### Scenario: Restart
- **WHEN** the user restarts a failed analysis that has partial labels
- **THEN** the partial labels are discarded and all candidate sentences are classified again

#### Scenario: Continue refused
- **WHEN** the saved transcript or speakers differ from those the partial labels were made for
- **THEN** continue is refused and the user can only restart

### Requirement: Analysis is done only when complete
The system SHALL record the analysis step as done only when every candidate sentence of the run has a label.

#### Scenario: Complete analysis
- **WHEN** every candidate sentence has a label at the end
- **THEN** the links are made, the result is saved and the analysis step is done

#### Scenario: Missing labels
- **WHEN** the job ends with fewer labels than candidate sentences
- **THEN** the step is failed with the labelled and expected counts and the partial labels are kept

### Requirement: One analysis at a time per run
The system SHALL refuse to start an analysis step, or any other step, for a run while that step is already running, and SHALL leave the running step unchanged.

#### Scenario: Second start refused
- **WHEN** a second analysis is requested for a run whose analysis step is running
- **THEN** the request is refused with an error and the first analysis continues

### Requirement: Manual corrections do not replace the analysis
The system SHALL save the user's manual category corrections through a request that changes only the corrections, and SHALL NOT accept labels from the page.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged
