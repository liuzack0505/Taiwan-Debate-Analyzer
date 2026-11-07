# debate-explorer Specification

## Purpose

Let the user explore an analyzed debate on one full-screen canvas: read the whole transcript as an article, see the statistics and the conclusion beside it, and show on demand how a QA chain or a conclusion idea connects units across the debate.

## Requirements

### Requirement: Each analysis has a full-screen explore page
The app SHALL have a page `/runs/<id>/explore` for each run. When the summary (step 5) is done, the header card of step 5 SHALL have a 「探索」 button that opens it, in the place and the style of the 下一步 button of the other steps. The page SHALL fill the window, SHALL NOT show the site header or the step banner, and SHALL have a link back to step 5. When the run has no finished analysis, the page SHALL say so and link back to the run instead of showing the canvas. The page SHALL NOT change any saved data.

#### Scenario: Open from the results
- **WHEN** the user presses 「探索」 in the header of step 5 of a run with a summary
- **THEN** `/runs/<id>/explore` opens full screen with the canvas, and the back link returns to step 5

#### Scenario: Run not analyzed
- **WHEN** the user opens the explore page of a run whose analysis is not done
- **THEN** the page says the analysis is not done and links back to the run

### Requirement: The canvas can be panned and zoomed
The canvas SHALL move when the user drags it or turns the wheel, as in Figma, and SHALL zoom around the pointer with Ctrl or ⌘ and the wheel or with a pinch, between a smallest scale that shows the whole content and a largest scale of at least 2×. It SHALL have buttons to zoom in, zoom out and 「全部顯示」 (fit all content in the window). Moving to a unit or a chain SHALL animate briefly and SHALL finish at a scale at which the text can be read.

#### Scenario: Fit all
- **WHEN** the user presses 「全部顯示」
- **THEN** the whole article, the statistics and the conclusion are visible in the window

#### Scenario: Zoom at the pointer
- **WHEN** the user holds Ctrl and turns the wheel over a paragraph
- **THEN** the canvas zooms and that paragraph stays under the pointer

### Requirement: The transcript is laid out as an article
The canvas SHALL show the whole transcript as one centered column of paragraphs, in time order, like an article. Each paragraph SHALL be one turn: consecutive units of the same speaker. A paragraph SHALL start with the speaker's name in the speaker's colour and the time of its first unit. A heading SHALL mark the start of each section (申論, 提問, 交叉詰問) when sections are known. Each unit SHALL be a piece of text in its paragraph, SHALL be marked by the colour of its category (using the user's changes), and SHALL be clickable. Units of the moderator and other speakers SHALL be shown without a category mark.

#### Scenario: Paragraphs follow the turns
- **WHEN** a candidate speaks three units and then the moderator speaks
- **THEN** the three units are one paragraph under the candidate's name, and the moderator starts a new paragraph

### Requirement: The statistics and the conclusion are on the canvas
The canvas SHALL show the category statistics of each candidate (the same numbers as the results step) above the article, and the exchange counts (questions answered, answered implicitly, not answered) when the run has them. When the run has a conclusion (policy summary), the canvas SHALL show it to the right of the article: for each candidate, the directions and their ideas. When there is no conclusion, that area SHALL say that the conclusion has not been made.

#### Scenario: Run with a conclusion
- **WHEN** the user opens the explore page of a run with a finished summary
- **THEN** the conclusion cards of every candidate are to the right of the article

### Requirement: A floating card shows one QA chain at a time
A card SHALL float over the top left of the canvas, with a slightly transparent background. Its header SHALL show the position of the selected chain among the run's chains in time order (for example 「12 / 39」, or the number of chains when none is selected) and buttons for the previous and the next chain. The card SHALL show only the selected chain: the time, the speaker and the first words (at most about 20 characters) of its first unit, the number of units, and, when the first unit is a judged question, its answer verdict. With no chain selected, the card SHALL say how to start. When the run has no reply links, the card SHALL say that the chains were not analyzed.

#### Scenario: Next chain
- **WHEN** chain 3 is selected and the user presses the next button
- **THEN** the card shows chain 4 as 「4 / n」 and the canvas moves to it

### Requirement: The chain card folds up
The card SHALL have a button that folds it up to its header (position and the previous and next buttons stay) and a button that unfolds it again; the folded card SHALL stay at the top left.

#### Scenario: Fold and unfold
- **WHEN** the user folds the card and then presses the next button and unfolds it
- **THEN** only the header was shown while folded, and after unfolding the card shows the next chain

### Requirement: Selecting a chain shows its lines
The user SHALL be able to select a chain with the card's previous and next buttons or by clicking any unit that belongs to a chain. When a chain is selected with the card, the canvas SHALL move so that the chain's first unit is in view; when it is selected by clicking one of its units, the canvas SHALL stay and that unit SHALL be focused. A selected chain SHALL highlight the chain's units, SHALL fade the other text, and SHALL draw a curved line from each unit of the chain to the unit it replies to. The card SHALL list the selected chain's units (time, speaker, first words). Clicking a unit in that list SHALL move the canvas to that unit and focus it at once. Pressing Escape or clicking empty canvas SHALL clear the selection.

#### Scenario: Click a unit in a chain
- **WHEN** the user clicks a unit that replies to an earlier question
- **THEN** the chain of that unit is selected, its lines appear, the card shows it and its units, and the canvas does not move

#### Scenario: Jump to a unit of the chain
- **WHEN** a chain of 8 units is selected and the user clicks its 6th unit in the card
- **THEN** the canvas moves to that unit and it is marked as the focused unit

### Requirement: Hovering a line shows the connection
Hovering or focusing a chain line SHALL show a floating card near the pointer with the two units it connects (speaker, time, text), the kind of connection and its details: a reply (marked when the user changed it, and as 回應攻擊 when it is the defense of an attack); when the earlier unit is a judged question for the later unit's speaker, the answer verdict (有回答, 隱含, 沒有回答) and, for no answer, its non-reply type; when the later unit is the asker's reaction to an answer, the follow-up kind. The values SHALL include the user's changes. The card SHALL disappear when the pointer leaves the line.

#### Scenario: A question not answered
- **WHEN** the user hovers the line from a candidate's reply to the opponent's question that was judged not answered with the type 轉移話題
- **THEN** the card shows both units, 「沒有回答」 and 「轉移話題」

### Requirement: A mini-map shows the whole debate
A mini-map in a corner of the window SHALL show the whole canvas in small, with the sections, a frame for the visible part, and marks for the units of the selected chain or of the selected conclusion idea. Clicking or dragging in the mini-map SHALL move the canvas to that place.

#### Scenario: See where a chain is
- **WHEN** a chain whose units are in the 提問 and the 交叉詰問 sections is selected
- **THEN** the mini-map shows marks in both sections

### Requirement: A conclusion idea links to its source units
Clicking an idea in a conclusion card SHALL select it: its source units SHALL be highlighted, the other text SHALL fade, lines SHALL be drawn from the idea to each source unit, and the canvas SHALL move to the first source unit. A bar floating over the top of the canvas SHALL show the selected idea with buttons for the previous and the next source unit and a cancel button. Cancelling (the button or Escape) SHALL clear the idea and SHALL move the canvas back to where it was when the user clicked the idea, not stay at the last source unit. Selecting an idea SHALL clear a selected chain, and selecting a chain SHALL clear a selected idea. A source unit that is no longer in the transcript SHALL be left out.

#### Scenario: Idea with two sources
- **WHEN** the user clicks an idea that comes from two units
- **THEN** both units are highlighted, two lines join them to the idea, and the next button moves the canvas from the first to the second unit

#### Scenario: Cancel goes back to the conclusion
- **WHEN** the user clicks an idea, steps to its second source unit and presses cancel
- **THEN** the highlight is gone and the canvas is back where it was when the idea was clicked
