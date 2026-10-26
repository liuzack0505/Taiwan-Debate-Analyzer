## ADDED Requirements

### Requirement: Saving a run file survives concurrent reads
The system SHALL save a run's files (record, transcript, speakers, analysis) successfully even when the same file is being read at that moment by another program, on every supported operating system. A reader SHALL always see either the previous complete file or the new complete file, never a partial one. If the file stays locked for longer than a short wait, the save SHALL fail with the underlying error.

#### Scenario: Save while the file is being read
- **WHEN** a step saves its file while repeated reads of the same file are in progress
- **THEN** the save completes, and every read returns valid, complete JSON

#### Scenario: Lock that does not clear
- **WHEN** the target file stays locked beyond the wait
- **THEN** the save fails with the original error message and the previous file is left unchanged

## MODIFIED Requirements

### Requirement: Progress is visible from any page load
While an analysis runs, the server SHALL keep its phase and how many sentences are classified of how many in memory and report them without reading or rewriting the run's files. The page SHALL show this progress by polling that report for the open run, SHALL stop polling when the open run changes, and SHALL load the full run only when the step is no longer running or when a run is opened. Progress is not saved to disk.

#### Scenario: Live progress
- **WHEN** an analysis is running for the open run
- **THEN** the page shows the classified count and updates it without a reload

#### Scenario: Reopen while running
- **WHEN** the user opens a run whose analysis is running
- **THEN** the page shows the live progress, not the start button

#### Scenario: Polling does not touch the files
- **WHEN** the page polls the progress of a running analysis
- **THEN** the server answers from memory and does not open the run's record, transcript, speaker or analysis files

#### Scenario: Analysis finishes while the page is polling
- **WHEN** the step finishes or fails between two polls
- **THEN** the next poll reports that it is no longer running, the page loads the full run, and the saved result or the failure is shown

#### Scenario: Saved batches are not lost to polling
- **WHEN** the page polls during an analysis that saves after every batch
- **THEN** every batch is saved and the analysis step does not fail because of the polling

#### Scenario: Server restarted during analysis
- **WHEN** the server is restarted while a step is running
- **THEN** the in-memory progress is gone, the step is shown as failed (interrupted) as before, and the saved partial labels are kept
