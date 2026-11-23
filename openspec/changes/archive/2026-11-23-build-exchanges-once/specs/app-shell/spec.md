# Spec Delta

## ADDED Requirements

### Requirement: The unit list shows the details of a unit
Each row of the unit list SHALL show, after the category, a detail column that depends on the category (the topic for self-promotion, the target for attack, the defense method for defense, nothing for other). The category and the detail SHALL be editable in the list, and the model's own values SHALL stay unchanged. The list SHALL NOT have a column for the role of a unit in the exchanges.

#### Scenario: Self-promotion
- **WHEN** a unit has the category self-promotion
- **THEN** the detail column offers policy and character, with the topic of the unit chosen

#### Scenario: Attack
- **WHEN** a unit has the category attack
- **THEN** the detail column offers each candidate and none, with the target of the unit chosen

#### Scenario: Defense
- **WHEN** a unit has the category defense
- **THEN** the detail column offers denial, shifting blame, minimizing, promising to correct and apology, with the defense method of the unit chosen

#### Scenario: No exchange column
- **WHEN** a unit replies to nothing and asks for an answer
- **THEN** its row shows the category and the detail, and no 交鋒 column

#### Scenario: Other
- **WHEN** a unit has the category other
- **THEN** the detail column is empty for it

#### Scenario: Change the category
- **WHEN** the user changes a unit from attack to defense
- **THEN** the detail column shows the defense method control for it, and the earlier target is kept but not shown

#### Scenario: Change a detail
- **WHEN** the user chooses another target for an attack unit
- **THEN** the change is saved, the attack matrix and the panel use the new target at once, and the model's own value is not changed

#### Scenario: Value the control does not offer
- **WHEN** the model gave the target host for an attack unit
- **THEN** the control shows host as well and the value stays until the user changes it

#### Scenario: Not chosen
- **WHEN** a defense unit has no defense method that the control offers
- **THEN** the control shows that nothing is chosen until the user chooses

#### Scenario: Back to the model's value
- **WHEN** the user chooses the value the model gave
- **THEN** no correction is kept for that field

## MODIFIED Requirements

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the notices, and the three tabs 統計, 單位 and 討論點 with the content of the selected tab

#### Scenario: Sentence list
- **WHEN** the unit list is shown
- **THEN** it has the columns time, speaker, unit text, category, detail and confidence, shows 20 units at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N units" in the notice
- **THEN** the 單位 tab is selected, and the unit list is filtered to the units below the threshold and scrolled into view

### Requirement: The results show the exchanges as a table
The results SHALL show an exchanges panel with one table: for each candidate and for question rounds and cross-examination, how many questions put to the candidate were answered, answered by implication or not answered, and the most frequent types of non-reply. The panel SHALL NOT show the chains; the 討論點 tab shows them.

#### Scenario: Counts
- **WHEN** the run has judgments of questions in question rounds and cross-examination
- **THEN** the table shows the counts per candidate and kind of section, using the corrected values

#### Scenario: No chains
- **WHEN** the run has chains
- **THEN** the panel shows only the table, with no chain, unit or control

#### Scenario: Not analyzed
- **WHEN** the run has no links
- **THEN** the panel says that the exchanges are not analyzed and that doing the analysis again makes them

### Requirement: The analysis card offers to redo only the reply analysis
When an analysis has a label for every candidate unit and no job runs, the card of the sentence classification step SHALL show the button 「只重做交鋒分析」 with a line that gives its estimate (Jev for the reply passes, and the exchange pass when an exchange model is used). The button SHALL start the reply passes with no confirmation, because no later result is removed. It SHALL be disabled when the analysis cannot start.

#### Scenario: Done analysis
- **WHEN** the analysis is done
- **THEN** the card shows 「下一步」, 「重新分析」 and 「只重做交鋒分析」, and a line 「只重做交鋒分析粗估約 …」

#### Scenario: Running
- **WHEN** the reply passes run
- **THEN** the card shows the progress and 「取消」, and no 「只重做交鋒分析」

### Requirement: The unit list is a list of cards on a phone
When the window is narrower than 600 px, the unit list SHALL show each unit as a card: the time, the speaker and the category on the first line, the unit text below them with the full width of the card, and then the detail and the confidence, each with its column name. The category and the detail SHALL stay editable in the card.

#### Scenario: Unit list on a phone
- **WHEN** the user opens the results in a window 390 px wide
- **THEN** each unit is a card, the category is on the line of the time and inside the window, and the unit text is almost as wide as the card

#### Scenario: Unit list on a desktop
- **WHEN** the window is 1440 px wide
- **THEN** the unit list is a table with the columns time, speaker, unit text, category, detail and confidence

## REMOVED Requirements

### Requirement: The unit list shows and edits the details and the speech act of a unit
**Reason**: Replaced by "The unit list shows the details of a unit": Jev gives no speech act.
**Migration**: None.
