# Spec Delta

## ADDED Requirements

### Requirement: An item names only the unit fields that are not sure
Each item SHALL name the unit, hold the same instructions and choices that Jev got for each field it names, and name only the fields that are not sure. The other fields of the item SHALL keep the answer of Jev.

#### Scenario: One field of a unit
- **WHEN** only the topic of a unit is not sure
- **THEN** the request asks for the topic of that unit only, with the choices of the topic question, and the category, target and defense type keep the answers of Jev

## MODIFIED Requirements

### Requirement: The new answer replaces the value and the answer of Jev is kept
The value that the recheck model chose SHALL replace the value of that field in the label, so that the statistics, the explore page, the exports and the published bundle use it. The analysis SHALL keep the answer of Jev and its confidence for each field that was asked, and SHALL mark the field as asked also when the model chose the same value. The user's own corrections SHALL still win over both.

#### Scenario: The model chooses the same value
- **WHEN** the recheck model chooses the value that Jev chose
- **THEN** the value does not change, and the field is marked as asked, so that a continue does not ask it again

#### Scenario: The user corrected the field
- **WHEN** the user changed the category of a unit, and the recheck model chose another one
- **THEN** the category of the user is the one that counts, and the model's two answers are kept

### Requirement: The rechecks run after their passes
The recheck of the classification SHALL run after the classification and before the exchange pass. The system SHALL make no other recheck.

#### Scenario: Order
- **WHEN** an analysis runs with a recheck model
- **THEN** no exchange request is sent before the recheck of the classification is done

#### Scenario: Continue after a cancel
- **WHEN** the analysis is cancelled in the middle of the recheck of the classification and the user continues
- **THEN** only the answers that are not sure and not yet asked are sent

## REMOVED Requirements

### Requirement: An item names only the fields that are not sure
**Reason**: The requirement covered the items of a judgment and of a reaction, which are removed.
**Migration**: None. See "An item names only the unit fields that are not sure".

### Requirement: A judgment or a follow-up is not sure by the confidence of its answer
**Reason**: The analysis no longer judges answers or reactions (see proposal.md).
**Migration**: None.
