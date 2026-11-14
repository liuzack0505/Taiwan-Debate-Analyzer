# Spec Delta

## MODIFIED Requirements

### Requirement: Models can be changed and reset
The 「模型」 section SHALL have one row per model with its use, a text field with the model id, and 「還原預設」: the text model for finding candidates, speaker suggestions and the policy summary (`OPENROUTER_MODEL`, default `anthropic/claude-haiku-5.5`), the unit split model (`SPLIT_MODEL`, default `anthropic/claude-haiku-5.5`), the reply link model (`LINK_MODEL`, default `anthropic/claude-haiku-5.5`), the recheck model for the answers of Jev that are not sure (`RECHECK_MODEL`, default `anthropic/claude-haiku-5.5`), speech to text (`TRANSCRIBE_MODEL`, default `microsoft/mai-transcribe-2`) and the Jev model (`JEV_MODEL`, default `jev-1.14.0`). An empty model id SHALL be refused. The description of the confidence threshold SHALL say that it also sets which answers are checked again.

#### Scenario: Reset a model
- **WHEN** the user presses 「還原預設」 on the unit split model
- **THEN** the field shows `anthropic/claude-haiku-5.5` and counts as an unsaved change if it differs from the saved value

#### Scenario: The link model
- **WHEN** the user opens the settings page
- **THEN** the 「模型」 section has a row 「找回應連結」 with `LINK_MODEL`

#### Scenario: The recheck model
- **WHEN** the user opens the settings page
- **THEN** the 「模型」 section has a row 「複查低信心」 with `RECHECK_MODEL`, and its reset shows `anthropic/claude-haiku-5.5`
