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
- **THEN** the verdicts are text and not menus, and no request is made except the example files and YouTube

#### Scenario: Unknown id
- **WHEN** the visitor opens `/a/<id>/explore` for an id that is not published
- **THEN** the page says that the analysis was not found and links to `/`

#### Scenario: Phone
- **WHEN** the page is shown at a width of 375 px
- **THEN** the panel is the bottom sheet and the page does not scroll sideways
