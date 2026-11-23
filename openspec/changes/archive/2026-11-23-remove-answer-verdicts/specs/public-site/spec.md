# Spec Delta

## MODIFIED Requirements

### Requirement: Each published analysis has a read-only explore page
The address `/a/<id>/explore` SHALL show the explore page of the local app (see `debate-explorer`) for the published analysis: the canvas with the transcript, the panel with its modes and the video tab, and the mini-map. It SHALL fill the window and SHALL have a link back to the statistics page `/a/<id>`. It SHALL NOT have a control that changes data. When the id has no file, the page SHALL say that the analysis was not found and link to the home page.

#### Scenario: Open from the statistics page
- **WHEN** the visitor presses 「探索」 on `/a/<id>`
- **THEN** `/a/<id>/explore` opens with the canvas, and its back link returns to `/a/<id>`

#### Scenario: Same modes as the app
- **WHEN** the visitor opens the tabs of the panel
- **THEN** the composition, the chains, the attacks, the conclusion and the video show the same content as the explore page of the app for that analysis

#### Scenario: No edit control
- **WHEN** the visitor selects a chain and clicks one of its reply rows
- **THEN** the page has no menu and no button that changes data, and no request is made except the example files and YouTube

#### Scenario: Unknown id
- **WHEN** the visitor opens `/a/<id>/explore` for an id that is not published
- **THEN** the page says that the analysis was not found and links to `/`

#### Scenario: Phone
- **WHEN** the page is shown at a width of 375 px
- **THEN** the panel is the bottom sheet and the page does not scroll sideways

### Requirement: The public pages have no control that starts work or changes data
No public page SHALL have a control that starts a transcription, an analysis or a summary, publishes, downloads, or changes a category, a detail or a link.

#### Scenario: Statistics page
- **WHEN** the statistics page shows an analysis with a summary
- **THEN** the summary has no 「產生結論」 or 「重新產生」 button and the page has no category menu

#### Scenario: Explore page
- **WHEN** the visitor clicks every button on the public explore page
- **THEN** no request is made except the example files and YouTube

## REMOVED Requirements

### Requirement: The analysis page shows the exchanges
**Reason**: The panel held only the table of answer verdicts.
**Migration**: None. The public explore page shows the discussion points.
