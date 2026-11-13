## MODIFIED Requirements

### Requirement: A changed link is saved and the chains follow
The system SHALL accept a change of the parent of a unit, including to none. The parent SHALL be an earlier unit by another speaker. The change SHALL be saved apart from the model's value, the chains SHALL be built again from the changed links, and the model's value SHALL stay unchanged. The 回應鏈 mode of the explore page SHALL let the user change a parent to none (「這不是回應」) and undo that change (see `debate-explorer`). A page control to choose another parent is left to a later change.

#### Scenario: Change a parent
- **WHEN** a changed parent for a unit is saved
- **THEN** the chains built from the links use it and the saved model value is unchanged

#### Scenario: Back to the model's value
- **WHEN** the user chooses the parent that the model gave
- **THEN** no correction is kept

#### Scenario: Not a reply
- **WHEN** the user presses 「這不是回應」 on a unit in the explore page
- **THEN** the correction 'no parent' is saved for that unit, the unit is not in the chain any more, and the link kinds of the other units are computed again
