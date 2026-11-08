## ADDED Requirements

### Requirement: A hover card shows the classification of a unit
When the pointer rests on a unit of a candidate for 1 second, a floating card SHALL appear next to the unit. The card SHALL show the speaker and the time of the unit, the category (類別) and the topic (主題), each with the confidence of the model as a percentage. The card SHALL show only the results of the classification call of JEV. It SHALL NOT show results of the reply, answer or follow-up calls.

#### Scenario: Rest on a unit
- **WHEN** the pointer stays on a candidate's attack unit about policy for 1 second
- **THEN** a card next to the unit shows the speaker, the time, 類別 攻擊 with its confidence and 主題 政策 with its confidence

#### Scenario: Short hover
- **WHEN** the pointer moves over a unit and leaves it before 1 second
- **THEN** no card appears

### Requirement: Only candidate units under the pointer get a hover card
The card SHALL NOT appear for units of the moderator or of other speakers, and SHALL NOT appear when a unit gets keyboard focus. Units SHALL NOT have a browser tooltip.

#### Scenario: Moderator
- **WHEN** the pointer stays on a unit of the moderator for 1 second
- **THEN** no card appears

#### Scenario: Keyboard focus
- **WHEN** a unit gets keyboard focus
- **THEN** no card appears

### Requirement: The hover card shows the changes of the user
When the user changed the category or the topic of a unit, the card SHALL show the value of the user for it, and a line with the answer of the model and its confidence.

#### Scenario: Changed category
- **WHEN** the model said 攻擊 with 92% and the user changed the category to 防禦
- **THEN** the card shows 類別 防禦 and the line 「使用者改過，模型：攻擊 92%」

### Requirement: The hover card closes
The card SHALL close when the pointer leaves the unit, and when the canvas is dragged or zoomed. The card SHALL NOT open while the canvas is dragged. Only one card SHALL be open at a time.

#### Scenario: Leave the unit
- **WHEN** the card is open and the pointer leaves the unit
- **THEN** the card closes

#### Scenario: Drag the canvas
- **WHEN** the card is open and the user drags the canvas
- **THEN** the card closes and does not open again during the drag
