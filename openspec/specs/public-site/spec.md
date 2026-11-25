# public-site Specification

## Purpose
Define the static public website: the home page, the statistics page and the read-only explore page of each published analysis, and what visitors can and cannot do. The site is built into plain files from the published analyses and reads only those files.

## Requirements

### Requirement: The site is built into static files
A build command SHALL write the public site as plain static files, together with a copy of the examples folder, into one output folder that any static host can serve. The built site SHALL need no server, no API key and no access to the data folder, and SHALL NOT call any address other than its own files and YouTube.

#### Scenario: Build output
- **WHEN** the build command runs with two published analyses
- **THEN** the output folder holds the home page, a statistics page and an explore page for each analysis, and the example files

#### Scenario: No server
- **WHEN** the output folder is served by a plain file server
- **THEN** both kinds of page work and show their data

### Requirement: The home page lists the published analyses
The address `/` SHALL show the header with the name "Debate Analyzer", the title "政見發表會逐句分析" with its subtitle, and a section with a heading, the number of analyses and one card for each, newest first. A card SHALL show the video thumbnail with the duration, the title, the candidate names and the publish date. The page SHALL end with a note that the classification and the summary can be wrong and that every result has a time for checking it in the video.

When the examples folder has collections, the page SHALL show them in their order, then 「其他」 for the published analyses in no collection (only when there is one), each with its number of analyses: at the left of the cards in a window wider than 760 px, and as one row of buttons above the cards that scrolls sideways in a narrower window. The page SHALL show the cards of one collection and its name as the heading. A click on a collection SHALL show its cards and put it in the address as `?collection=<id>` (`other` for 「其他」); the page SHALL show the collection of the address, else the first one. When there is no collection, the heading SHALL be "所有分析" and all cards SHALL be shown.

#### Scenario: Cards
- **WHEN** three analyses are published and there is no collection
- **THEN** three cards are shown under "所有分析", newest first, and the section says three analyses

#### Scenario: Collections
- **WHEN** two published analyses are in 「2026地方選舉」 and one is in no collection
- **THEN** the page lists 「2026地方選舉」 and 「其他」, shows the two cards of 「2026地方選舉」, and a click on 「其他」 shows the third card and the address ends with `?collection=other`

#### Scenario: Phone
- **WHEN** the page is 375 px wide and has collections
- **THEN** the collections are one row of buttons above the cards and the page does not scroll sideways

#### Scenario: No analyses
- **WHEN** nothing is published
- **THEN** the section says that there is no analysis yet

#### Scenario: Open a card
- **WHEN** the visitor clicks a card
- **THEN** the address becomes `/a/<id>` and that analysis opens

### Requirement: The analysis page has the parts of the design in order
The address `/a/<id>` SHALL be the statistics page of the analysis. It SHALL show, in order: a link back to the home page, named and opening the collection of the analysis (「其他」 when it is in none, "所有分析" when there is no collection); the header with the publish date, the title, the candidate chips and a 「探索」 button that opens `/a/<id>/explore`; the policy summary when it exists; the composition of each candidate's speech; the attack table with its detail panel; and the exchanges. These parts SHALL be the same components as in the local app. The page SHALL NOT show a video, a list of units, downloads, confidence numbers, a low-confidence notice or any control that changes data. A time on the page SHALL be text and SHALL NOT be a control.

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

### Requirement: Missing data is explained
When an analysis id has no file, the analysis page SHALL say that the analysis was not found and link to the home page. When the index cannot be read, the home page SHALL say that the list cannot be loaded.

#### Scenario: Unknown id
- **WHEN** the visitor opens `/a/<id>` for an id that is not published
- **THEN** the page says that the analysis was not found and links to `/`

#### Scenario: Index missing
- **WHEN** the index file is missing or broken
- **THEN** the home page says that the list cannot be loaded, and the header still works

### Requirement: The public pages use the same calm style and are readable
The public pages SHALL use the colors, radii and fonts of the local app, keep the contrast of text at least 4.5:1, show a visible focus ring on every control, and work at 375 px without sideways scrolling of the page.

#### Scenario: Narrow screen
- **WHEN** a public page is shown at a width of 375 px
- **THEN** the page does not scroll sideways

#### Scenario: Read only
- **WHEN** a visitor clicks every button on an analysis page
- **THEN** no request is made except the example files and YouTube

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

### Requirement: The public explore page shows only published values
The hover card of a unit on the public explore page SHALL show the speaker, the time, the category and the topic. For the category and for the topic, at the end of its row, it SHALL show:
- 「信心 N%」 when the value is the answer of Jev and was not rechecked;
- 「信心 N%・Haiku已複查」 when the recheck model checked it and kept the answer of Jev;
- 「Haiku已複查」 when the recheck model changed it;
- nothing when the user changed it.

It SHALL NOT show the answer of Jev that the recheck replaced, the line 「Haiku 重選，Jev：…」, or a line with the value of the model. The statistics page SHALL still show no confidence.

#### Scenario: Hover card
- **WHEN** the pointer stays on a candidate's attack unit for half a second and Jev gave 攻擊 with 90 %
- **THEN** the card shows 類別 攻擊 with 「信心 90%」

#### Scenario: Rechecked
- **WHEN** the recheck model kept the category of a unit and changed its topic
- **THEN** the category row ends with 「信心 90%・Haiku已複查」 and the topic row with 「Haiku已複查」

#### Scenario: Changed by the user
- **WHEN** the user changed the category of a unit before publishing
- **THEN** the category row has no confidence and no recheck note

### Requirement: The public pages have no control that starts work or changes data
No public page SHALL have a control that starts a transcription, an analysis or a summary, publishes, downloads, or changes a category, a detail or a link.

#### Scenario: Statistics page
- **WHEN** the statistics page shows an analysis with a summary
- **THEN** the summary has no 「產生結論」 or 「重新產生」 button and the page has no category menu

#### Scenario: Explore page
- **WHEN** the visitor clicks every button on the public explore page
- **THEN** no request is made except the example files and YouTube

### Requirement: The public site does not change collections
The public pages SHALL NOT have a control that adds, renames, deletes or orders a collection or moves an analysis. They SHALL read the collections only from the examples folder.

#### Scenario: Read only
- **WHEN** the visitor opens the home page with collections
- **THEN** the collections are buttons that only choose which cards are shown
