# Spec Delta

## MODIFIED Requirements

### Requirement: API keys are shown only as set or not set
The 「API 金鑰」 section SHALL have one card each for OpenRouter (finding candidates, transcription, speaker suggestions, unit split, exchanges, policy summary) and TypeSafe (Jev, classification), with a state chip, a password field, 「顯示」 (shows what the user typed) and a link to get a key. The server SHALL NOT send a saved key to the page: it SHALL send only whether the key is set and its last 4 characters. An empty field SHALL keep the saved key; a typed value SHALL replace it when saved.

#### Scenario: A saved key
- **WHEN** the OpenRouter key is set
- **THEN** the card shows 「已設定」 and 「…3f9a」 (its last 4 characters), the field is empty, and no response from the server holds the key

#### Scenario: No key
- **WHEN** no TypeSafe key is set
- **THEN** the card shows 「尚未設定」, and the note says the app runs in mock mode until a key is saved

### Requirement: Models can be changed and reset
The 「模型」 section SHALL have one row per model with its use, a text field with the model id, and 「還原預設」: the text model for finding candidates, speaker suggestions and the policy summary (`OPENROUTER_MODEL`, default `anthropic/claude-haiku-5.5`), the unit split model (`SPLIT_MODEL`, default `anthropic/claude-haiku-5.5`), the exchange model (`EXCHANGE_MODEL`, default `anthropic/claude-haiku-5.5`), the recheck model for the answers of Jev that are not sure (`RECHECK_MODEL`, default `anthropic/claude-haiku-5.5`), speech to text (`TRANSCRIBE_MODEL`, default `microsoft/mai-transcribe-2`) and the Jev model (`JEV_MODEL`, default `jev-1.14.0`). An empty model id SHALL be refused. The description of the confidence threshold SHALL say that it also sets which answers are checked again.

#### Scenario: Reset a model
- **WHEN** the user presses 「還原預設」 on the unit split model
- **THEN** the field shows `anthropic/claude-haiku-5.5` and counts as an unsaved change if it differs from the saved value

#### Scenario: The link model
- **WHEN** the user opens the settings page
- **THEN** the 「模型」 section has a row 「找交鋒」 with `EXCHANGE_MODEL`, and no row for `LINK_MODEL`

#### Scenario: The recheck model
- **WHEN** the user opens the settings page
- **THEN** the 「模型」 section has a row 「複查低信心」 with `RECHECK_MODEL`, and its reset shows `anthropic/claude-haiku-5.5`

### Requirement: Pipeline parameters have limits
The 「流程參數」 section SHALL say that only work started after saving uses new values, and SHALL have, each with a description, a unit and − / ＋ buttons: concurrent Jev requests (default 8, 1–32), sentences per batch (20, 5–100), context sentences before (4, 0–10) and after (2, 0–10), the short-unit merge length (10 characters, 0–30), concurrent turns in the unit split (4, 1–12), concurrent turns in the exchange pass (4, 1–12) and concurrent candidates in the summary (4, 1–12); a slider for the confidence threshold (50%, 0–100%); and a collapsed 「進階」 row, opened with 「展開」, with the audio chunk length (120 seconds, 30–240) and the keyword cap for the speech model (30, 0–200). The buttons SHALL stop at the limits, and the server SHALL refuse a value outside them.

#### Scenario: At the limit
- **WHEN** the concurrent Jev requests are 32
- **THEN** ＋ is disabled

#### Scenario: A value out of range
- **WHEN** a request to save sets the batch size to 0
- **THEN** the server refuses it with a message and nothing is saved
