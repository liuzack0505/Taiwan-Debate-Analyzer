## ADDED Requirements

### Requirement: The unit list is a list of cards on a phone
When the window is narrower than 600 px, the unit list SHALL show each unit as a card: the time, the speaker and the category on the first line, the unit text below them with the full width of the card, and then the detail, the speech act and the confidence, each with its column name. The category, the detail and the speech act SHALL stay editable in the card.

#### Scenario: Unit list on a phone
- **WHEN** the user opens the results in a window 390 px wide
- **THEN** each unit is a card, the category is on the line of the time and inside the window, and the unit text is almost as wide as the card

#### Scenario: Unit list on a desktop
- **WHEN** the window is 1440 px wide
- **THEN** the unit list is a table with the columns time, speaker, unit text, category, detail, speech act and confidence

### Requirement: Names and counts in tables do not break
In every table of the app, a candidate name SHALL NOT break inside the name, and a count SHALL stay on the same line as the last word of its label. The exchange table and the attack matrix SHALL fit in 358 px (a 390 px window with its margins) without a sideways scroll.

#### Scenario: Names and counts
- **WHEN** the exchange table and the attack matrix are shown in a window 390 px wide
- **THEN** no candidate name breaks, 「轉而談自己的政治論點 16」 does not leave 「16」 alone on a line, and neither table scrolls sideways

### Requirement: Candidate cards fill the row
The composition cards and the policy summary cards SHALL use as many columns as fit (each at least 320 px wide), so that two candidates fill the row and no empty column is left. A narrow window SHALL show one card per row.

#### Scenario: Two candidates
- **WHEN** a run with two candidates is shown in a window 1440 px wide
- **THEN** the two composition cards and the two summary cards each fill half of the row

#### Scenario: Three candidates
- **WHEN** a run with three candidates is shown in a window 1280 px wide
- **THEN** the three composition cards are on one row

### Requirement: A step card has one filled button
Each step card SHALL show at most one filled button at a time: the main action of the step (start, next, or the action that continues the step). The publish button (「發佈到公開網站」 and 「重新發佈」) SHALL be an outline button, and its text SHALL have a contrast of at least 4.5:1 in light and dark mode.

#### Scenario: Done analysis
- **WHEN** the analysis is done and not published
- **THEN** 「下一步」 is the only filled button, and 「發佈到公開網站」 is an outline button

### Requirement: The step banner is one row on a phone
When the window is narrower than 760 px, the step banner SHALL be one row: each step is its state circle, and only the open step also shows its name. Each step SHALL stay a button that the user can press, with its number, name and state as its accessible name. The banner SHALL be less than 70 px high.

#### Scenario: Phone
- **WHEN** the user opens a run in a window 390 px wide
- **THEN** the banner is one row less than 70 px high, it shows the five circles and the name of the open step, and a press on another circle opens that step

#### Scenario: Desktop
- **WHEN** the window is 1440 px wide
- **THEN** the banner shows the five steps with their names, as before

### Requirement: The step list on the home page is not a control
The five steps on the home page SHALL be a flat numbered list with the name of each step and one line about it. The list SHALL NOT look like a control: no card, no shadow, no pointer cursor and no hover or press effect. No step in the list SHALL be a link or a button.

#### Scenario: Home page steps
- **WHEN** the user opens `/` and moves the pointer over a step of the list
- **THEN** the step shows its number, name and one line, and nothing changes under the pointer

### Requirement: Font sizes come from one scale
The stylesheet SHALL define a type scale of ten sizes as tokens (`--fs-2xs` 12 px, `--fs-xs` 13 px, `--fs-s` 14 px, `--fs-m` 15 px, `--fs-body` 17 px, `--fs-l` 20 px, `--fs-xl` 24 px, `--fs-2xl` 32 px, `--fs-3xl` 44 px, `--fs-hero` 60 px). A new or changed rule SHALL use these tokens and SHALL NOT add a font size in pixels.

#### Scenario: Changed component
- **WHEN** a rule of the unit list, the section band, the banner, the unit step or the settings page is changed
- **THEN** its font size is one of the tokens
