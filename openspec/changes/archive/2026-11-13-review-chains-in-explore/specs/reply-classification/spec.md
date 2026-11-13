## ADDED Requirements

### Requirement: Answer verdicts have their own style
The answer verdicts SHALL NOT use the colours of the categories. Each verdict SHALL have an icon and its name: ✓ 有回答, ◐ 隱含回答, ✕ 沒有回答. A verdict chip SHALL have a neutral background. The colours SHALL be theme tokens with light and dark values, and the text and icons SHALL have enough contrast on the chip. The explore panel and the line card of the explore page SHALL use this style.

#### Scenario: Not answered is not an attack
- **WHEN** a question was not answered
- **THEN** its verdict shows ✕ 沒有回答 on a neutral chip, not in the red of the attack category

#### Scenario: Dark mode
- **WHEN** the system uses dark mode
- **THEN** the verdict chips use the dark values of the tokens

### Requirement: The exchange table shows the verdict icons
The exchange table (the results step, the public page and the explore panel) SHALL show the icon of each verdict before its name and number, and SHALL show the line 「隱含：沒有直接說，但從內容可推出答案」 below the table.

#### Scenario: Exchange table
- **WHEN** the user reads the exchange table of a candidate with 4 answered, 1 implicit and 2 not answered questions in question rounds
- **THEN** the cell shows ✓ 有回答 4・◐ 隱含回答 1・✕ 沒有回答 2, and the line below the table explains 隱含
