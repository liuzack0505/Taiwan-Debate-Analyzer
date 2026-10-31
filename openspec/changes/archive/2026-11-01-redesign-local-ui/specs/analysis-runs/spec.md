# Spec Delta

## MODIFIED Requirements

### Requirement: Run list with current states
The home page SHALL show the recorded runs as tiles, newest first, each with its source or title, creation time and the current state of its four steps: video source, speaker segmentation, sentence classification and policy summary. The state of a step that is running in the open run SHALL be visible in the step banner while it runs.

#### Scenario: Viewing past runs
- **WHEN** the user opens the home page
- **THEN** every recorded run is listed as a tile with its step states

#### Scenario: Live state
- **WHEN** a step of the open run is running, finishes or fails
- **THEN** the displayed state of that step in the step banner changes accordingly without a page reload

### Requirement: Reopen and resume
The user SHALL be able to open any recorded run to see its saved results, and for a run whose next step is pending or failed, to continue from that step without repeating the steps that are done. Each run SHALL have its own address, `/runs/<id>`: opening a run SHALL show that address, and loading that address SHALL open the run. A run that is opened without a chosen step SHALL show the view of its first step that is not done, with the control that continues from it, or the view of the last step when all are done.

#### Scenario: Reopen a finished run
- **WHEN** the user opens a run whose transcript, speaker and analysis steps are done, with or without a summary
- **THEN** the transcript, speakers, any saved corrections, the analysis results and any saved summary are shown as they were saved, without any model or network call

#### Scenario: Resume after failed split
- **WHEN** the user opens a run whose transcript step is done and speaker step failed
- **THEN** the speaker segmentation view shows a control that continues from the speaker step using the saved transcript and the transcript is not fetched again

#### Scenario: Open a run from its address
- **WHEN** the user loads `/runs/<id>` for a recorded run, or reloads the browser while that run is open
- **THEN** that run opens as if it were chosen from the home page

#### Scenario: Opening a run changes the address
- **WHEN** the user opens a run from a tile on the home page, or a new run is created
- **THEN** the browser address becomes `/runs/<id>` for that run, and the browser back button returns to the previous address

#### Scenario: Unknown or malformed run address
- **WHEN** the user loads `/runs/<id>` with an id that is not a UUID or is not recorded
- **THEN** the page says that the analysis was not found and links to the home page

#### Scenario: Next step is the summary
- **WHEN** the user opens a run whose analysis is done and whose summary step is pending
- **THEN** the policy summary view is shown, which offers to make the summary, and the user can open sentence classification from the banner to see the results
