## ADDED Requirements

### Requirement: A run can be deleted
The system SHALL delete a run when the user asks for it. When the delete ends, these things SHALL be true:
- No job of the run is running. This includes transcription, speaker suggestion, unit splitting, analysis and policy summary.
- The run is not published. Its bundle and its index entry are removed from the examples folder.
- The folder `data/<id>/` is gone, with all its files.

The system SHALL delete a run that cannot be read. It SHALL accept only a well-formed UUID and SHALL NOT remove anything outside the data directory. When the run does not exist, the system SHALL answer that the run was not found.

A job that stops because of the delete SHALL NOT write to the run again, SHALL NOT create its folder again and SHALL NOT log an error. After the delete, the run SHALL not be in the run list, and opening `/runs/<id>` SHALL show that the run was not found.

#### Scenario: Delete a finished run
- **WHEN** the user deletes a run whose steps are all done
- **THEN** `data/<id>/` is gone and the run list does not include the run

#### Scenario: Delete a published run
- **WHEN** the user deletes a run that is published
- **THEN** its bundle and its index entry are gone from the examples folder, and its folder is gone from `data/`

#### Scenario: Delete a running run
- **WHEN** the analysis of a run is running and the user deletes the run
- **THEN** the analysis stops, the folder is gone, and the folder does not come back when the stopped job ends

#### Scenario: Delete an unreadable run
- **WHEN** the run folder has a broken `run.json` and the user deletes the run
- **THEN** the folder is gone

#### Scenario: Bad or unknown id
- **WHEN** a delete asks for an id that is not a UUID, or for a UUID that has no folder
- **THEN** the answer is 400 for the bad id and 404 for the unknown id, and nothing is removed
