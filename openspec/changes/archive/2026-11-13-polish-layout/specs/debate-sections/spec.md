## ADDED Requirements

### Requirement: Section kinds are shown with greys and a pattern
The section band of the speaker step SHALL show the kind of each turn with greys and a pattern, not with hues, so that a kind cannot be mistaken for a candidate colour or the accent colour: 申論 a light grey, 提問 the light grey with diagonal lines, 交叉詰問 a dark grey, and an unclassified turn an outline only. The dark grey SHALL have a contrast of at least 3:1 with the card and with the light grey, in light and dark mode.

#### Scenario: Not a candidate colour
- **WHEN** the colours of the section marks are checked
- **THEN** each one is grey, in light and dark mode, and every candidate colour has a hue

### Requirement: The section band has a legend
The section band SHALL have a legend that shows each mark with its name: 申論, 提問, 交叉詰問, 未分類. The legend SHALL use the same marks as the band.

#### Scenario: Legend
- **WHEN** the user opens the speaker step
- **THEN** the band has a legend with the four marks and their names
