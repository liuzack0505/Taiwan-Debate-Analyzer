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
The sentence classification part SHALL show the video at full width, a bar and legend of the categories, and the units in a scrolling area. While the video plays, the current unit SHALL be enlarged and marked and kept in the middle of the area. Each unit SHALL have the color of its category and show its speaker and time, and a click on it SHALL move the video to it. For a bundle of the first format, the units are its sentences.

#### Scenario: Follow the video
- **WHEN** the video time moves into a unit
- **THEN** that unit becomes the current one and is scrolled to the middle of the area

#### Scenario: Fainter neighbors
- **WHEN** a unit is current
- **THEN** the units before and after it are shown fainter, the farther the fainter

#### Scenario: Seek
- **WHEN** the visitor clicks a unit
- **THEN** the video moves to the start of that unit and plays

#### Scenario: Colors
- **WHEN** units of the four categories are shown
- **THEN** each has the color of its category and the category name is available as text

#### Scenario: No video
- **WHEN** the analysis has no video id
- **THEN** the video and the follow behavior are not shown and the units are still listed

#### Scenario: A long unit
- **WHEN** a unit spans several sentences
- **THEN** it is one item in the area and stays current for its whole time range

### Requirement: A floating card shows the details of a sentence
When the pointer is on a unit or the unit has keyboard focus, a floating card SHALL show its category, time range, speaker and topic, and, when they apply, the target of an attack or defense, that the unit is a question, the defense type, the answered value and type of non-reply of a question for each candidate, and an action that plays the video from that unit. The card SHALL NOT hide the current unit.

#### Scenario: Attack sentence
- **WHEN** the pointer is on an attack unit
- **THEN** the card shows the category, time, speaker, topic and the target of the attack

#### Scenario: Defense sentence
- **WHEN** the pointer is on a defense unit
- **THEN** the card also shows the defense type

#### Scenario: Question
- **WHEN** the pointer is on a question unit that both candidates replied to
- **THEN** the card says that it is a question and shows for each candidate whether it was answered and the type of non-reply

#### Scenario: Old bundle
- **WHEN** the pointer is on a unit of a bundle of the first format
- **THEN** the card shows no speech act and no reply judgment, and nothing fails

#### Scenario: Keyboard
- **WHEN** a unit gets keyboard focus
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

### Requirement: Hovering a unit of a chain shows the whole chain
When the pointer is on a unit that belongs to a chain, or the unit has keyboard focus, or the unit is tapped on a touch screen, the page SHALL show the whole chain of that unit, from its first unit to its last, in order of time. The chain SHALL be shown in the same way for a question, an answer and a follow-up. A unit that is in no chain SHALL NOT show a chain.

#### Scenario: Hover a question
- **WHEN** the pointer is on a question that a media asker asked and both candidates answered
- **THEN** the whole chain is shown: the question, the answers of both candidates and any follow-ups, in order of time

#### Scenario: Hover an answer in the middle
- **WHEN** the pointer is on an answer unit in the middle of a chain
- **THEN** the same whole chain is shown, including the question before it

#### Scenario: Over sections
- **WHEN** the question is in a statement and the answer is in a cross-examination far later in the video
- **THEN** both are in the chain shown, with their times

#### Scenario: Touch
- **WHEN** the user taps a question on a phone
- **THEN** the same chain is shown, and a tap elsewhere closes it

#### Scenario: Keyboard
- **WHEN** a unit of a chain gets keyboard focus
- **THEN** the same chain is shown

#### Scenario: A question with no replies
- **WHEN** the pointer is on a question that nobody replied to
- **THEN** the card says that it is a question and shows no chain

#### Scenario: Old bundle
- **WHEN** the pointer is on a unit of a bundle of the first format
- **THEN** no chain is shown and nothing fails

### Requirement: Each step of a shown chain gives the facts and a way to play the video
Each step of a chain shown on the analysis page SHALL show the speaker, the time and the text of the unit, the reply judgments of a question unit, and the follow-up kind of a follow-up unit. Each step SHALL have an action that plays the video on the page from it.

#### Scenario: Question not answered
- **WHEN** a step is a question that a candidate did not reply to
- **THEN** it shows that candidate's type of non-reply

#### Scenario: Play from a step
- **WHEN** the user presses the time of a step in the chain
- **THEN** the video on the page plays from that time

### Requirement: The analysis page shows the exchanges
When the bundle has chains, the analysis page SHALL show the exchanges, read-only, in the same form as the local results, and each unit SHALL play the video on the page from its time. When the bundle has no chains the page SHALL NOT show an empty panel.

#### Scenario: Bundle with exchanges
- **WHEN** the user opens an analysis whose bundle has chains
- **THEN** the exchanges are shown with no controls to change them

#### Scenario: Bundle without exchanges
- **WHEN** the user opens an analysis of the first bundle format
- **THEN** no exchanges panel is shown
