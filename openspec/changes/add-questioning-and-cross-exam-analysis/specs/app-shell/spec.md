# Spec Delta

## MODIFIED Requirements

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the low-confidence notice (only when some units are below the threshold), the section filter with the composition, attack matrix and panel, the exchanges, the unit list

#### Scenario: Sentence list
- **WHEN** the unit list is shown
- **THEN** it has the columns time, speaker, unit text, category, detail, speech act and confidence, shows 20 units at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N units" in the notice
- **THEN** the unit list is filtered to the units below the threshold and scrolled into view

## REMOVED Requirements

### Requirement: The sentence list shows and edits the details of a sentence
**Reason**: The list now shows units, and a speech-act column takes the place of the evidence column, so the requirement is renamed.
**Migration**: See "The unit list shows and edits the details and the speech act of a unit" in this change.

## ADDED Requirements

### Requirement: The unit list shows and edits the details and the speech act of a unit
Each row of the unit list SHALL show, after the category, a detail column that depends on the category (the topic for self-promotion, the target for attack, the defense method for defense, nothing for other), and then a speech-act column (question, assertion or other). The category, the detail and the speech act SHALL all be editable in the list, and the model's own values SHALL stay unchanged. For an analysis of versions 1 to 3, the rows are its sentences.

#### Scenario: Self-promotion
- **WHEN** a unit has the category self-promotion
- **THEN** the detail column offers policy and character, with the topic of the unit chosen

#### Scenario: Attack
- **WHEN** a unit has the category attack
- **THEN** the detail column offers each candidate and none, with the target of the unit chosen

#### Scenario: Defense
- **WHEN** a unit has the category defense
- **THEN** the detail column offers denial, shifting blame, minimizing, promising to correct and apology, with the defense method of the unit chosen

#### Scenario: Speech act
- **WHEN** a unit is shown in the list
- **THEN** the speech-act column offers question, assertion and other, with the value of the unit chosen

#### Scenario: Speech act not analyzed
- **WHEN** a row is from an analysis made before speech acts existed
- **THEN** the speech-act column shows no value chosen until the user chooses one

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

### Requirement: The results show the exchanges as a table
The results SHALL show an exchanges panel with one table: for each candidate and for question rounds and cross-examination, how many questions put to the candidate were answered, answered by implication or not answered, and the most frequent types of non-reply. The panel SHALL NOT show the chains for now; how to show the chains, and where the user changes judgments, follow-up kinds and parents, is left to a later change.

#### Scenario: Counts
- **WHEN** the run has judgments of questions in question rounds and cross-examination
- **THEN** the table shows the counts per candidate and kind of section, using the corrected values

#### Scenario: No chains
- **WHEN** the run has chains
- **THEN** the panel shows only the table, with no chain, unit or control

#### Scenario: Not analyzed
- **WHEN** the run has no reply links
- **THEN** the panel says that the exchanges are not analyzed and that doing the analysis again makes them
