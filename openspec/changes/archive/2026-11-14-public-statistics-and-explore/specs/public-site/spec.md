# Spec Delta

## ADDED Requirements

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
- **THEN** no 「這不是回應」 button shows, the verdicts are text and not menus, and no request is made except the example files and YouTube

#### Scenario: Unknown id
- **WHEN** the visitor opens `/a/<id>/explore` for an id that is not published
- **THEN** the page says that the analysis was not found and links to `/`

#### Scenario: Phone
- **WHEN** the page is shown at a width of 375 px
- **THEN** the panel is the bottom sheet and the page does not scroll sideways

### Requirement: The public explore page shows only published values
The hover card of a unit on the public explore page SHALL show the speaker, the time, the category and the topic. It SHALL NOT show a confidence, and SHALL NOT show a line with the value of the model.

#### Scenario: Hover card
- **WHEN** the pointer stays on a candidate's attack unit for 1 second
- **THEN** the card shows 類別 攻擊 and the topic with no percentage

### Requirement: The public pages have no control that starts work or changes data
No public page SHALL have a control that starts a transcription, an analysis or a summary, publishes, downloads, or changes a category, a detail, a link or a verdict.

#### Scenario: Statistics page
- **WHEN** the statistics page shows an analysis with a summary
- **THEN** the summary has no 「產生結論」 or 「重新產生」 button and the page has no category menu

#### Scenario: Explore page
- **WHEN** the visitor clicks every button on the public explore page
- **THEN** no request is made except the example files and YouTube

## MODIFIED Requirements

### Requirement: The site is built into static files
A build command SHALL write the public site as plain static files, together with a copy of the examples folder, into one output folder that any static host can serve. The built site SHALL need no server, no API key and no access to the data folder, and SHALL NOT call any address other than its own files and YouTube.

#### Scenario: Build output
- **WHEN** the build command runs with two published analyses
- **THEN** the output folder holds the home page, a statistics page and an explore page for each analysis, and the example files

#### Scenario: No server
- **WHEN** the output folder is served by a plain file server
- **THEN** both kinds of page work and show their data

### Requirement: The analysis page has the parts of the design in order
The address `/a/<id>` SHALL be the statistics page of the analysis. It SHALL show, in order: a link back to all analyses; the header with the publish date, the title, the candidate chips and a 「探索」 button that opens `/a/<id>/explore`; the policy summary when it exists; the composition of each candidate's speech; the attack table with its detail panel; and the exchanges. These parts SHALL be the same components as in the local app. The page SHALL NOT show a video, a list of units, downloads, confidence numbers, a low-confidence notice or any control that changes data. A time on the page SHALL be text and SHALL NOT be a control.

#### Scenario: Order of the parts
- **WHEN** an analysis with a summary is opened
- **THEN** the parts are in this order: header with the 「探索」 button, policy summary, composition, attack table with panel, exchanges

#### Scenario: Summary cards
- **WHEN** a summary exists
- **THEN** there is one card for each candidate with up to three directions, each idea has one time, and the time is not a button

#### Scenario: Attack panel
- **WHEN** the visitor chooses a cell of the attack table
- **THEN** the panel shows one attack with its replies and has previous and next buttons, and its times are not buttons

#### Scenario: Hidden parts
- **WHEN** any analysis page is shown
- **THEN** it has no video, no download button, no confidence number, no category dropdown and no publish control

### Requirement: The analysis page shows the exchanges
When the bundle has chains, the analysis page SHALL show the exchanges, read-only, in the same form as the local results. When the bundle has no chains the page SHALL NOT show an empty panel.

#### Scenario: Bundle with exchanges
- **WHEN** the user opens an analysis whose bundle has chains
- **THEN** the exchanges are shown with no controls to change them

#### Scenario: Bundle without exchanges
- **WHEN** the user opens an analysis whose bundle has no chains
- **THEN** no exchanges panel is shown

## REMOVED Requirements

### Requirement: The sentences scroll like a teleprompter in step with the video
**Reason**: The public site has only the statistics page and the explore page.
**Migration**: Read the transcript with the video on `/a/<id>/explore` (video tab and follow mode of the explore page).

### Requirement: Times on the page play the video on the page
**Reason**: The statistics page has no video; its times are text.
**Migration**: Open the explore page and play the unit there.

### Requirement: Each step of a shown chain gives the facts and a way to play the video
**Reason**: The chain card of the teleprompter is removed.
**Migration**: The chain mode of the explore page shows each unit of a chain and plays the video from it.

### Requirement: A floating card shows the details of a unit
**Reason**: The teleprompter and its card are removed.
**Migration**: The hover card of the explore page shows the category and the topic of a unit.

### Requirement: Pointing at a unit of a chain shows the whole chain
**Reason**: The teleprompter and its chain card are removed.
**Migration**: A click on a unit in the chain mode of the explore page selects its chain.
