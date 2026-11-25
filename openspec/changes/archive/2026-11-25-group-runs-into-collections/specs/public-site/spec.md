## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The public site does not change collections
The public pages SHALL NOT have a control that adds, renames, deletes or orders a collection or moves an analysis. They SHALL read the collections only from the examples folder.

#### Scenario: Read only
- **WHEN** the visitor opens the home page with collections
- **THEN** the collections are buttons that only choose which cards are shown
