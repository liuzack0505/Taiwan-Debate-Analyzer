# Spec Delta

## MODIFIED Requirements

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the low-confidence notice (only when some sentences are below the threshold), composition, attack matrix and panel, sentence list

#### Scenario: Sentence list
- **WHEN** the sentence list is shown
- **THEN** it has the columns time, speaker, sentence, category, detail, evidence and confidence, shows 20 sentences at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N sentences" in the notice
- **THEN** the sentence list is filtered to the sentences below the threshold and scrolled into view

## ADDED Requirements

### Requirement: The sentence list shows and edits the details of a sentence
Each row of the sentence list SHALL show, after the category, a detail column that depends on the category (the topic for self-promotion, the target for attack, the defense method for defense, nothing for other), and then an evidence column (yes or no). The category, the detail and the evidence SHALL all be editable in the list, and the model's own values SHALL stay unchanged.

#### Scenario: Self-promotion
- **WHEN** a sentence has the category self-promotion
- **THEN** the detail column offers policy and character, with the topic of the sentence chosen

#### Scenario: Attack
- **WHEN** a sentence has the category attack
- **THEN** the detail column offers each candidate and none, with the target of the sentence chosen

#### Scenario: Defense
- **WHEN** a sentence has the category defense
- **THEN** the detail column offers denial, shifting blame, minimizing, promising to correct and apology, with the defense method of the sentence chosen

#### Scenario: Evidence
- **WHEN** a sentence has the category self-promotion, attack or defense
- **THEN** the evidence column offers yes and no, with the value of the sentence chosen

#### Scenario: Other
- **WHEN** a sentence has the category other
- **THEN** the detail column and the evidence column are empty for it

#### Scenario: Change the category
- **WHEN** the user changes a sentence from attack to defense
- **THEN** the detail column shows the defense method control for it, and the earlier target is kept but not shown

#### Scenario: Change a detail
- **WHEN** the user chooses another target for an attack sentence
- **THEN** the change is saved, the attack matrix and the panel use the new target at once, and the model's own value is not changed

#### Scenario: Value the control does not offer
- **WHEN** the model gave the target host for an attack sentence
- **THEN** the control shows host as well and the value stays until the user changes it

#### Scenario: Not chosen
- **WHEN** a defense sentence has no defense method that the control offers
- **THEN** the control shows that nothing is chosen until the user chooses

#### Scenario: Back to the model's value
- **WHEN** the user chooses the value the model gave
- **THEN** no correction is kept for that field
