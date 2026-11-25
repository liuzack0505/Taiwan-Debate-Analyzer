## MODIFIED Requirements

### Requirement: The published bundle holds nothing private
The bundle SHALL NOT hold the reference transcript, source address, video description, model probabilities, model names or model costs, and SHALL NOT hold defense links, an evidence flag or a promise flag. Of the confidence numbers it SHALL hold only those of the category and the topic of a unit, and only when the published value is the answer of Jev (not changed by the recheck and not changed by the user). It SHALL mark a category or topic that the recheck model checked, when the user did not change it, and SHALL NOT hold the answer of Jev that the recheck replaced, the target or defense confidences, or the name of the recheck model.

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No model data
- **WHEN** an analysis is published
- **THEN** the bundle has no model probabilities, model names, model costs, defense links, evidence flags or promise flags, and no confidence of a target or a defense type

#### Scenario: Card data
- **WHEN** a unit has 類別 攻擊 from Jev with 87 %, and 主題 that the recheck changed from 政策 to 人格
- **THEN** the bundle holds 攻擊 with 0.87, and for the topic only 人格 with the recheck mark: no confidence and not 政策

#### Scenario: A field the user changed
- **WHEN** the user changed the category of a unit
- **THEN** the bundle holds the user value for the category with no confidence and no recheck mark
