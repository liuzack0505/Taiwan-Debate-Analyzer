## ADDED Requirements

### Requirement: The unit step folds each turn
The unit step SHALL show each turn folded at first: its header and the first line of its first unit. A button in the header of the turn SHALL open it and show every unit. Its name SHALL say how many units the turn has (「展開 N 個單位」, or 「展開全文」 for one unit), and 「收起」 SHALL fold the turn again. A turn with only one short unit SHALL have no button. Folding SHALL NOT change any unit and SHALL NOT send a request.

#### Scenario: Open the step
- **WHEN** the user opens the unit step of a run with 92 split turns
- **THEN** each turn shows its first unit on one line, and the page is much shorter than with every unit shown

#### Scenario: Open one turn
- **WHEN** the user presses 「展開 3 個單位」 on a turn
- **THEN** the three units of that turn are shown, the button says 「收起」, and the other turns stay folded

### Requirement: All turns can be opened or folded at once
The button 「全部展開」 above the list SHALL open every turn that can be folded, and then its name SHALL be 「全部收起」, which folds every turn. The fold buttons SHALL work with the keyboard and SHALL say whether their turn is open (`aria-expanded`).

#### Scenario: Open all
- **WHEN** the user presses 「全部展開」
- **THEN** every turn shows all its units and the button says 「全部收起」

#### Scenario: Keyboard
- **WHEN** the user moves the focus to the fold button of a turn and presses Enter
- **THEN** the turn opens and the button has `aria-expanded="true"`
