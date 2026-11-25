## MODIFIED Requirements

### Requirement: The public explore page shows only published values
The hover card of a unit on the public explore page SHALL show the speaker, the time, the category and the topic. For the category and for the topic, at the end of its row, it SHALL show:
- 「信心 N%」 when the value is the answer of Jev and was not rechecked;
- 「信心 N%・Haiku已複查」 when the recheck model checked it and kept the answer of Jev;
- 「Haiku已複查」 when the recheck model changed it;
- nothing when the user changed it.

It SHALL NOT show the answer of Jev that the recheck replaced, the line 「Haiku 重選，Jev：…」, or a line with the value of the model. The statistics page SHALL still show no confidence.

#### Scenario: Hover card
- **WHEN** the pointer stays on a candidate's attack unit for half a second and Jev gave 攻擊 with 90 %
- **THEN** the card shows 類別 攻擊 with 「信心 90%」

#### Scenario: Rechecked
- **WHEN** the recheck model kept the category of a unit and changed its topic
- **THEN** the category row ends with 「信心 90%・Haiku已複查」 and the topic row with 「Haiku已複查」

#### Scenario: Changed by the user
- **WHEN** the user changed the category of a unit before publishing
- **THEN** the category row has no confidence and no recheck note
