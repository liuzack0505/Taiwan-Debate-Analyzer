# app-settings Specification

## Purpose

Let the owner see and change the app's settings (the API keys, the models and the pipeline parameters) on a settings page, save them to the project's `.env`, and have new work use them without a restart.

## Requirements

### Requirement: A settings page shows the three groups of settings
The app SHALL have a page at `/settings` with the title 設定, a side list of its sections (API 金鑰, 模型, 流程參數) that scrolls to each section, and the sections in that order. A save bar SHALL say how many changes are not saved and name them, and SHALL have 「儲存設定」 (save them), disabled with no changes; the bar SHALL float at the bottom of the window only while there are unsaved changes or a save error, and otherwise SHALL be a plain row at the end of the page, so that it covers nothing when there is nothing to save; on a phone the floating bar SHALL be one line (the names of the changes may be left out there, the count stays); a setting changed back to its saved value SHALL no longer count as a change. The bar SHALL also have 「全部恢復預設」, which sets every setting except the API keys to its default (and drops a key that was typed but not saved) as unsaved changes; it SHALL be disabled when every such setting already has its default.

#### Scenario: Open the page
- **WHEN** the user clicks 「設定」 in the header
- **THEN** `/settings` opens with the three sections and the current value of every setting

#### Scenario: Unsaved changes
- **WHEN** the user changes the batch size and the TypeSafe key
- **THEN** the bar says 「2 項變更還沒儲存：TypeSafe 金鑰、每批句數。」, and setting the batch size back and clearing the key leaves no changes

#### Scenario: Back to the defaults
- **WHEN** 「同時送出的分類請求」 is saved as 32 and the user presses 「全部恢復預設」
- **THEN** it shows 8, the bar names it as an unsaved change, the saved keys stay, and nothing is written until 「儲存設定」

#### Scenario: Nothing to save
- **WHEN** the user opens the settings page on a phone and changes nothing
- **THEN** the save bar is not on the screen; it is the last row of the page, and its buttons can still be reached with the keyboard

#### Scenario: A change on a phone
- **WHEN** the user changes the batch size in a window 390 px wide
- **THEN** the bar floats at the bottom of the window, is one line less than 72 px high, and says 「1 項變更還沒儲存」; changing the value back makes it a plain row at the end of the page again

### Requirement: API keys are shown only as set or not set
The 「API 金鑰」 section SHALL have one card each for OpenRouter (finding candidates, transcription, speaker suggestions, unit split, exchanges, policy summary) and TypeSafe (Jev, classification), with a state chip, a password field, 「顯示」 (shows what the user typed) and a link to get a key. The server SHALL NOT send a saved key to the page: it SHALL send only whether the key is set and its last 4 characters. An empty field SHALL keep the saved key; a typed value SHALL replace it when saved.

#### Scenario: A saved key
- **WHEN** the OpenRouter key is set
- **THEN** the card shows 「已設定」 and 「…3f9a」 (its last 4 characters), the field is empty, and no response from the server holds the key

#### Scenario: No key
- **WHEN** no TypeSafe key is set
- **THEN** the card shows 「尚未設定」, and the note says the classification uses the keyword classifier until a key is saved

### Requirement: The OpenRouter key can be tested
The OpenRouter card SHALL have 「測試連線」. It SHALL check the typed key, or the saved key when nothing is typed, with OpenRouter's key-info request, which costs nothing, and SHALL show 「已連線」, 「金鑰無效」 or 「連不上 OpenRouter」 with the time of the test. The TypeSafe card SHALL have no test button.

#### Scenario: A good key
- **WHEN** the user presses 「測試連線」 with a valid key
- **THEN** the chip shows 「已連線」 and the note gives the time of the test

#### Scenario: A wrong key
- **WHEN** OpenRouter refuses the key
- **THEN** the chip shows 「金鑰無效」 and nothing is saved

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
