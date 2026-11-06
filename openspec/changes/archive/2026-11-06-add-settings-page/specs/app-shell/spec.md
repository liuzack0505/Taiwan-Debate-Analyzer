# Spec Delta

## MODIFIED Requirements

### Requirement: The header is slim and shows no connection status
Every page SHALL show a header with the name "Debate Analyzer" that links to `/`, and links to 「首頁」 (`/`) and 「設定」 (`/settings`); the link of the open page SHALL be marked as current. The header SHALL NOT show the status of the Jev connection or the running mode.

#### Scenario: Header on every page
- **WHEN** the user opens the home page, the new analysis page or any run
- **THEN** the header shows "Debate Analyzer" and a click on it opens `/`

#### Scenario: Settings link
- **WHEN** the user clicks 「設定」 in the header
- **THEN** the settings page opens and 「設定」 is marked as the current page
