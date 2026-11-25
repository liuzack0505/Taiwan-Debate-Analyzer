## MODIFIED Requirements

### Requirement: Each analysis is a run with its own folder
The system SHALL create a new run, identified by a UUID, whenever the user loads a transcript from a YouTube URL (with or without a reference transcript) or the built-in sample, and SHALL store everything about that run in its own folder named by that UUID in the `runs` folder of the project's `data` directory (`data/runs/<uuid>/`). A run folder SHALL NOT move when the collection of the run changes. A run made from pasted text before this source form existed SHALL still be listed and opened.

#### Scenario: New run per load
- **WHEN** the user loads a transcript
- **THEN** a folder `data/runs/<uuid>/` exists for it, with a UUID not used by any other run

#### Scenario: Repeating a step keeps the run
- **WHEN** the user re-splits the speakers or re-runs the analysis of an open run
- **THEN** the same run folder is updated instead of a new run being created

#### Scenario: Reference transcript is kept
- **WHEN** the user loads a video with a reference transcript
- **THEN** the run folder records that a reference was used, and reopening the run does not need the reference again

### Requirement: A run can be deleted
The system SHALL delete a run when the user asks for it. When the delete ends, these things SHALL be true:
- No job of the run is running. This includes transcription, speaker suggestion, unit splitting, analysis and policy summary.
- The run is not published. Its bundle and its index entry are removed from the examples folder.
- The run is in no collection.
- The folder `data/runs/<id>/` is gone, with all its files.

The system SHALL delete a run that cannot be read. It SHALL accept only a well-formed UUID and SHALL NOT remove anything outside the data directory. When the run does not exist, the system SHALL answer that the run was not found.

A job that stops because of the delete SHALL NOT write to the run again, SHALL NOT create its folder again and SHALL NOT log an error. After the delete, the run SHALL not be in the run list, and opening `/runs/<id>` SHALL show that the run was not found.

#### Scenario: Delete a finished run
- **WHEN** the user deletes a run whose steps are all done
- **THEN** `data/runs/<id>/` is gone and the run list does not include the run

#### Scenario: Delete a published run
- **WHEN** the user deletes a run that is published
- **THEN** its bundle and its index entry are gone from the examples folder, and its folder is gone from `data/runs/`

#### Scenario: Delete a running run
- **WHEN** the analysis of a run is running and the user deletes the run
- **THEN** the analysis stops, the folder is gone, and the folder does not come back when the stopped job ends

#### Scenario: Delete an unreadable run
- **WHEN** the run folder has a broken `run.json` and the user deletes the run
- **THEN** the folder is gone

#### Scenario: Bad or unknown id
- **WHEN** a delete asks for an id that is not a UUID, or for a UUID that has no folder
- **THEN** the answer is 400 for the bad id and 404 for the unknown id, and nothing is removed

#### Scenario: Delete a run in a collection
- **WHEN** the user deletes a run that is in the collection 「2026公投」
- **THEN** the collection no longer lists the run

## ADDED Requirements

### Requirement: Runs are grouped into collections
The system SHALL keep the collections (分區) in the file `data/collections.json`: a list in the order the user gives, where each collection has an id, a name and the ids of its runs. The id of a collection SHALL NOT change when the collection is renamed. A run SHALL be in one collection at most. A run in no collection SHALL be in 「未歸類」, which is not stored in the file, is always last, and cannot be renamed, deleted or moved.

The system SHALL let the user add a collection (it goes last), rename it, delete it, give a new order of all collections, and move a run to a collection or to 「未歸類」. A deleted collection SHALL send its runs to 「未歸類」 and SHALL NOT delete a run. A name SHALL be trimmed and SHALL be refused when it is empty, longer than 20 characters, the name of another collection, or 「未歸類」. A new run SHALL be in 「未歸類」. Every change SHALL be written so that a failure never leaves half a file, and changes SHALL be done one after the other. A change SHALL be possible while a step of a run in the collection is running.

#### Scenario: Add and order
- **WHEN** the user adds 「2024總統大選」, 「2026公投」 and 「2026地方選舉」, then gives the order 2026地方選舉, 2026公投, 2024總統大選
- **THEN** `data/collections.json` lists the three collections in that order

#### Scenario: Move a run
- **WHEN** a run in 「2026公投」 is moved to 「2026地方選舉」
- **THEN** 「2026地方選舉」 lists the run and 「2026公投」 does not

#### Scenario: Delete a collection
- **WHEN** the user deletes a collection with two runs
- **THEN** the two runs are in 「未歸類」 and their folders stay

#### Scenario: Refused name
- **WHEN** the user names a collection 「未歸類」, an empty name, a name of 21 characters or the name of another collection
- **THEN** the change is refused with a reason and the file does not change

#### Scenario: Change during a step
- **WHEN** the analysis of a run is running and the user renames its collection or moves the run
- **THEN** the change is saved and the analysis goes on in the same folder
