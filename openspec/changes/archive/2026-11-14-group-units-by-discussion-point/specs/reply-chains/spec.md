# Spec Delta

## MODIFIED Requirements

### Requirement: The whole chain can be read from any of its units
For any unit in a chain, the system SHALL give each whole chain of that unit: every unit of each discussion point that holds the unit (see `discussion-points`), in order of time, including the parts before and after that unit.

#### Scenario: From a question
- **WHEN** the chains of a question that is in one point are asked for
- **THEN** there is one chain, with the question and every other unit of its discussion point, in order of time

#### Scenario: From a reply
- **WHEN** the chains of a reply in the middle are asked for
- **THEN** each holds its whole chain, including the units before the reply

#### Scenario: Unit in two points
- **WHEN** the chains of a unit that is in two points are asked for
- **THEN** there are two chains, in time order of their first units

### Requirement: A changed link is saved and the chains follow
The system SHALL accept a change of the parent of a unit, including to none. The parent SHALL be an earlier unit by another speaker. The change SHALL be saved apart from the model's value, the trees of the chains and the link kinds SHALL follow the changed links, and the model's value SHALL stay unchanged. The 討論點 tab of step 4 SHALL let the user change a parent to none (「這不是回應」) and undo that change (see `discussion-points`). A changed parent SHALL NOT change the points of a unit. A page control to choose another parent is left to a later change.

#### Scenario: Change a parent
- **WHEN** a changed parent for a unit is saved
- **THEN** the trees of the chains use it and the saved model value is unchanged

#### Scenario: Back to the model's value
- **WHEN** the user chooses the parent that the model gave
- **THEN** no correction is kept

#### Scenario: Not a reply
- **WHEN** the user presses 「這不是回應」 on a unit in the 討論點 tab of step 4
- **THEN** the correction 'no parent' is saved for that unit, the unit stays in its points, at the top level, and the link kinds of the other units are computed again

### Requirement: The reply links are disclosed and estimated
The note that tells the user what is sent to OpenRouter SHALL name the step that finds the reply links. When a link model is used, the card of the analysis step SHALL give an estimate of the link step after the Jev estimate. The estimate SHALL include the discussion point request (see `discussion-points`).

#### Scenario: Disclosure
- **WHEN** the user reads the note about external processing on the home page
- **THEN** it names the step that finds who replies to whom

#### Scenario: Estimate
- **WHEN** the link model is the default Claude Haiku 5.5 and the analysis step is open for a debate of about 29,000 characters and 42 candidate turns
- **THEN** the card says 「找回應連結粗估約 …」 with a cost of about US$0.07

## REMOVED Requirements

### Requirement: Chains are trees of units made from the links
**Reason**: A chain made from every connected link holds several discussion points.
**Migration**: A chain is one discussion point (`discussion-points`, "A connection is one discussion point"). Do the reply passes again on a run to get its points.
