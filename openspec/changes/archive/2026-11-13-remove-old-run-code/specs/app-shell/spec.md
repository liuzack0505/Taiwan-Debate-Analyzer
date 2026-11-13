## MODIFIED Requirements

### Requirement: The unit list shows and edits the details and the speech act of a unit
Each row of the unit list SHALL show, after the category, a detail column that depends on the category (the topic for self-promotion, the target for attack, the defense method for defense, nothing for other), and then a speech-act column (question, assertion or other). The category, the detail and the speech act SHALL all be editable in the list, and the model's own values SHALL stay unchanged.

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
- **WHEN** a unit has no speech act from the model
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
