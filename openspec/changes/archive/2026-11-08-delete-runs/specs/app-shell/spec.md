## MODIFIED Requirements

### Requirement: A tile shows the key facts of a run and opens it
Each tile SHALL show the video thumbnail, the title, the candidate names, one progress mark for each of the five steps, and the creation time. A click on a tile SHALL open `/runs/<id>`. A run that cannot be read SHALL show a tile that says so and does not open. A tile SHALL show a neutral picture when the run has no video or the thumbnail does not load.

Each tile SHALL have a delete button. Unreadable tiles SHALL have one too. A click on the delete button SHALL NOT open the run. It SHALL show a confirmation in the tile. The confirmation SHALL name the run, SHALL say that the delete cannot be undone, and SHALL have a delete button and a cancel button. The page SHALL NOT use a browser dialog. When the run is published or a step is running, the confirmation SHALL also say that the delete unpublishes the run or stops the step. When the user confirms, the tile SHALL go away without a reload of the page. When the delete fails, the tile SHALL stay and show the error.

#### Scenario: Open from a tile
- **WHEN** the user clicks the tile of a run
- **THEN** the address becomes `/runs/<id>` and that run opens

#### Scenario: Unreadable run
- **WHEN** a run folder cannot be read
- **THEN** its tile says that the record cannot be read and a click does nothing

#### Scenario: No thumbnail
- **WHEN** the run is the built-in sample or the thumbnail fails to load
- **THEN** the tile shows a neutral picture and all other facts

#### Scenario: Delete from a tile
- **WHEN** the user clicks the delete button of a tile and then confirms
- **THEN** the tile goes away, the other tiles stay, and the address stays `/`

#### Scenario: Cancel the delete
- **WHEN** the user clicks the delete button of a tile and then cancels
- **THEN** the confirmation goes away, and the run and its tile stay
