## MODIFIED Requirements

### Requirement: The home page starts and reopens analyses
The address `/` SHALL show a video URL form at the top and, below it, the recorded runs: the collections at the left and the tiles of the chosen collection at the right, newest first. The heading over the tiles SHALL be the name of the chosen collection. The home page SHALL NOT show the content of any run. A link on the form SHALL load the built-in sample.

#### Scenario: Home page lists runs
- **WHEN** the user opens `/?collection=<id>` and three runs are in that collection
- **THEN** the form is shown, the heading is the name of the collection and three tiles follow, newest first

#### Scenario: No runs yet
- **WHEN** the user opens `/` and no run is recorded
- **THEN** the form is shown and a short line says that no analysis exists yet

#### Scenario: Sample
- **WHEN** the user uses the sample link
- **THEN** the sample run is created and its analysis page opens

## ADDED Requirements

### Requirement: The home page shows one collection at a time
The list at the left of the tiles SHALL show the collections in the user order and 「未歸類」 last, each with its number of runs. A click on a name SHALL show the tiles of that collection and SHALL put it in the address as `?collection=<id>` (`unsorted` for 「未歸類」) without a new history entry. Without `?collection=`, the home page SHALL show the collection chosen last in this browser, else 「未歸類」. An unknown id SHALL show 「未歸類」. An empty collection SHALL say that a tile can be dragged onto its name.

#### Scenario: Choose a collection
- **WHEN** the user clicks 「2026公投」
- **THEN** the address is `/?collection=<id>`, the heading is 「2026公投」 and only its tiles are shown

#### Scenario: Reload
- **WHEN** the user reloads `/?collection=<id>`
- **THEN** the same collection is shown

### Requirement: The user edits the collections on the home page
The collection list SHALL have 「＋ 新增分區」, which opens a text box at the end of the list: Enter adds the collection and shows it, Escape closes the box. A double click on a name SHALL open the same text box in its place to rename it. A delete button on a name SHALL ask in the row, SHALL say how many runs go to 「未歸類」, and SHALL delete only after the user confirms; the page SHALL NOT use a browser dialog. A refused name SHALL keep the text box open and show the reason. Dragging a name onto the upper half of another name SHALL put it before that name, onto the lower half after it, and onto 「未歸類」 last. 「未歸類」 SHALL have no delete button, SHALL NOT open the text box and SHALL NOT be dragged.

#### Scenario: Add
- **WHEN** the user clicks 「＋ 新增分區」, types 「2024總統大選」 and presses Enter
- **THEN** the collection is last before 「未歸類」 and it is shown

#### Scenario: Delete
- **WHEN** the user clicks the delete button of a collection with one run
- **THEN** the row asks 「刪除「…」？1 筆分析會移到未歸類。」 and nothing is deleted until the user confirms

#### Scenario: Order
- **WHEN** the user drags 「2026公投」 onto the upper half of 「2026地方選舉」
- **THEN** 「2026公投」 is before 「2026地方選舉」 and the new order is saved

### Requirement: A tile is moved by dragging it onto a collection
The user SHALL move a run by dragging its tile onto the name of a collection or onto 「未歸類」; this SHALL be the only way to move a run. While a tile is over a name, the name SHALL be marked. After the drop, the tile SHALL leave the shown collection when it is another one, and the numbers of runs SHALL change.

#### Scenario: Move a tile
- **WHEN** the user drags a tile of 「未歸類」 onto 「2026公投」
- **THEN** the tile is no longer shown, 「2026公投」 has one more run and 「未歸類」 one less

### Requirement: The run page links back to its collection
The page of a run SHALL show above the step banner a link with the name of the collection of the run (「未歸類」 when it has none). The link SHALL open the home page with that collection.

#### Scenario: Back to the collection
- **WHEN** the user opens a run of 「2026公投」 and clicks the link 「2026公投」
- **THEN** the home page shows 「2026公投」
