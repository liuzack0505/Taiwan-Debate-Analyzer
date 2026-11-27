## MODIFIED Requirements

### Requirement: API keys are shown only as set or not set
The 「API 金鑰」 section SHALL have one card each for OpenRouter (finding candidates, transcription, speaker suggestions, unit split, exchanges, policy summary) and TypeSafe (Jev, classification), with a state chip, a password field, 「顯示」 (shows what the user typed) and a link to get a key. The server SHALL NOT send a saved key to the page: it SHALL send only whether the key is set and its last 4 characters. An empty field SHALL keep the saved key; a typed value SHALL replace it when saved.

#### Scenario: A saved key
- **WHEN** the OpenRouter key is set
- **THEN** the card shows 「已設定」 and 「…3f9a」 (its last 4 characters), the field is empty, and no response from the server holds the key

#### Scenario: No key
- **WHEN** no TypeSafe key is set
- **THEN** the card shows 「尚未設定」, and the note says the classification uses the keyword classifier until a key is saved

### Requirement: Saving writes .env and applies at once
「儲存設定」 SHALL write each changed setting to the `.env` file in the project folder, changing its line or adding one, and SHALL keep every other line and comment. The server SHALL use the saved values at once, with no restart. A step that is already running SHALL keep the values it started with; the next step started SHALL use the new ones. A setting at its default SHALL still be written, so that `.env` shows what is used.

#### Scenario: Save a parameter
- **WHEN** the user sets the batch size to 30 and saves
- **THEN** `.env` has `ANALYSIS_BATCH=30`, its other lines are unchanged, and the next analysis saves every 30 units

#### Scenario: Save a key
- **WHEN** the user types a TypeSafe key and saves
- **THEN** `.env` has the new `TYPESAFE_API_KEY`, the next analysis classifies with Jev instead of the keyword classifier, and the card shows 「已設定」

#### Scenario: Running step
- **WHEN** an analysis is running and the user saves a new context size
- **THEN** the running analysis keeps the old size and the next one uses the new size

#### Scenario: Write fails
- **WHEN** `.env` cannot be written
- **THEN** the page shows the error, nothing is applied, and the changes stay unsaved on the page
