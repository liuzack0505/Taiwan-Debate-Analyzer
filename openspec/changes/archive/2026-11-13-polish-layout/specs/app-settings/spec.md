## MODIFIED Requirements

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
