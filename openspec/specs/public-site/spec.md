# public-site Specification

## Purpose
Define the static public website: its two pages, the synced teleprompter next to the video, and what visitors can and cannot do. The site is built into plain files from the published analyses and reads only those files.

## Requirements

### Requirement: The site is built into static files
A build command SHALL write the public site as plain static files, together with a copy of the examples folder, into one output folder that any static host can serve. The built site SHALL need no server, no API key and no access to the data folder, and SHALL NOT call any address other than its own files and YouTube.

#### Scenario: Build output
- **WHEN** the build command runs with two published analyses
- **THEN** the output folder holds the home page, a page for each analysis and the example files

#### Scenario: No server
- **WHEN** the output folder is served by a plain file server
- **THEN** both kinds of page work and show their data

### Requirement: The home page lists the published analyses
The address `/` SHALL show the header with the name "Debate Analyzer", the title "政見發表會逐句分析" with its subtitle, and a section "所有分析" with the number of analyses and one card for each, newest first. A card SHALL show the video thumbnail with the duration, the title, the candidate names and the publish date. The page SHALL end with a note that the classification and the summary can be wrong and that every result has a time for checking it in the video.

#### Scenario: Cards
- **WHEN** three analyses are published
- **THEN** three cards are shown, newest first, and the section says three analyses

#### Scenario: No analyses
- **WHEN** nothing is published
- **THEN** the section says that there is no analysis yet

#### Scenario: Open a card
- **WHEN** the visitor clicks a card
- **THEN** the address becomes `/a/<id>` and that analysis opens

### Requirement: The analysis page has the parts of the design in order
The address `/a/<id>` SHALL show, in order: a link back to all analyses; the header with the publish date, the title and the candidate chips; the policy summary when it exists; the composition of each candidate's speech; the attack table with its detail panel; and the sentence classification. It SHALL NOT show downloads, confidence numbers, a low-confidence notice or any control that changes data.

#### Scenario: Order of the parts
- **WHEN** an analysis with a summary is opened
- **THEN** the parts are in this order: header, policy summary, composition, attack table with panel, sentence classification

#### Scenario: Summary cards
- **WHEN** a summary exists
- **THEN** there is one card for each candidate with up to three directions, and each idea has one time

#### Scenario: Attack panel
- **WHEN** the visitor chooses a cell of the attack table
- **THEN** the panel shows one attack with its replies and has previous and next buttons

#### Scenario: Hidden parts
- **WHEN** any analysis page is shown
- **THEN** it has no download button, no confidence number, no category dropdown and no publish control

### Requirement: The sentences scroll like a teleprompter in step with the video
The sentence classification part SHALL show the video at full width, a bar and legend of the categories, and the sentences in a scrolling area. While the video plays, the current sentence SHALL be enlarged and marked and kept in the middle of the area. Each sentence SHALL have the color of its category and show its speaker and time, and a click on it SHALL move the video to it.

#### Scenario: Follow the video
- **WHEN** the video time moves into a sentence
- **THEN** that sentence becomes the current one and is scrolled to the middle of the area

#### Scenario: Fainter neighbors
- **WHEN** a sentence is current
- **THEN** the sentences before and after it are shown fainter, the farther the fainter

#### Scenario: Seek
- **WHEN** the visitor clicks a sentence
- **THEN** the video moves to the start of that sentence and plays

#### Scenario: Colors
- **WHEN** sentences of the four categories are shown
- **THEN** each has the color of its category and the category name is available as text

#### Scenario: No video
- **WHEN** the analysis has no video id
- **THEN** the video and the follow behavior are not shown and the sentences are still listed

### Requirement: A floating card shows the details of a sentence
When the pointer is on a sentence or the sentence has keyboard focus, a floating card SHALL show its category, time range, speaker and topic, and, when they apply, the target of an attack or defense, whether it has specific evidence, the defense type, and an action that plays the video from that sentence. The card SHALL NOT hide the current sentence.

#### Scenario: Attack sentence
- **WHEN** the pointer is on an attack sentence
- **THEN** the card shows the category, time, speaker, topic and the target of the attack

#### Scenario: Defense sentence
- **WHEN** the pointer is on a defense sentence
- **THEN** the card also shows the defense type

#### Scenario: Keyboard
- **WHEN** a sentence gets keyboard focus
- **THEN** the same card is shown

### Requirement: Times on the page play the video on the page
Every time in the policy summary and in the attack detail panel SHALL scroll to the video of the sentence classification part and play it from that sentence. Paging in the attack panel and choosing a cell SHALL NOT move the video.

#### Scenario: Time in the summary
- **WHEN** the visitor clicks the time of an idea
- **THEN** the page scrolls to the video, which plays from that sentence

#### Scenario: Paging
- **WHEN** the visitor presses next in the attack panel
- **THEN** the video does not move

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
