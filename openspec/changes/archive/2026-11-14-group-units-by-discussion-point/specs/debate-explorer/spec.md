# Spec Delta

## MODIFIED Requirements

### Requirement: A floating card shows one QA chain at a time
In a window that is 700 px wide or wider, a panel SHALL float over the top left of the canvas, with a slightly transparent background. It SHALL NOT be wider than the window minus its margins. In a narrower window, the panel SHALL be a bottom sheet (see "On a phone the panel is a bottom sheet"). Its header SHALL have four tabs in this order: 發言組成, 討論點, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode and SHALL NOT move the canvas. Escape and a click on empty canvas SHALL clear the selection of the current mode only.

In the 討論點 mode, the previous and next buttons SHALL step through a set of chains. The set depends on the unit that the user chose on the canvas:
- When no unit is chosen, the set is all chains of the run, in time order. The panel SHALL show the position of the selected chain in it. An example is 「12 / 39」. When no chain is selected, the panel SHALL show the number of chains. The buttons go around in a loop: the statistics (no chain selected), chain 1, …, the last chain, and then the statistics again. From the statistics, the next button selects the first chain and the previous button selects the last chain. From the first chain, the previous button goes back to the statistics, and from the last chain the next button goes back to the statistics.
- When the user chose a unit that is in one chain or more (see "Selecting a chain shows its lines"), the set is only the chains that hold that unit, in time order. The panel SHALL show the line 「這個單位的討論點」, and the position in this set (an example is 「1 / 2」). The buttons go around in a loop in this set only, without the statistics. When the unit is in one chain, the row SHALL show only the title. The set SHALL be all chains again when no unit is chosen: after Escape, a click on empty canvas, or a click on a unit that is in no chain.

The panel SHALL also show:
- Only the selected chain: its title, the time and the speaker of its first unit, the number of units and, when units of the chain are judged questions, a summary of their answer verdicts (the number of each verdict, with its icon).

When no chain is selected, the panel SHALL show a list of all chains in time order, which the user can scroll. Each row SHALL show the number of the chain, the speaker colour and the time of its first unit, its title, the icons and numbers of its verdicts, and the number of units. A click on a row SHALL select that chain, as the next button does. Below the list, the panel SHALL show the exchange table: for each candidate and section, the number of questions answered, answered implicitly and not answered. When the run has no discussion points, the panel SHALL tell the user that the points were not analyzed. A chain is a discussion point (see `discussion-points`).

#### Scenario: Next chain
- **WHEN** chain 3 is selected and the user presses the next button
- **THEN** the panel shows chain 4 as 「4 / n」 and the canvas moves to it

#### Scenario: The chains go around in a loop
- **WHEN** the 討論點 tab shows the statistics and the user presses the previous button, then the next button, then the next button again
- **THEN** the panel shows the last chain as 「n / n」, then the statistics, then the first chain as 「1 / n」

#### Scenario: The chains of a clicked unit
- **WHEN** the run has 22 chains and the user clicks a unit on the canvas that is in chain 4 and chain 9
- **THEN** the panel shows chain 4 with 「這個單位的討論點」 and 「1 / 2」; the next button shows chain 9 as 「2 / 2」, and the next button again shows chain 4

#### Scenario: Back to all chains
- **WHEN** the panel shows chain 9 as 「2 / 2」 for a clicked unit and the user presses Escape, then the next button
- **THEN** the panel shows the statistics with the list of all 22 chains, and then chain 1 as 「1 / 22」

#### Scenario: A unit in one chain
- **WHEN** the user clicks a unit on the canvas that is only in chain 7
- **THEN** the panel shows chain 7 with 「這個單位的討論點」 and its title, with no previous or next button

#### Scenario: Jump to a chain from the list
- **WHEN** no chain is selected and the user clicks the row of chain 7 in the list
- **THEN** the panel shows chain 7 as 「7 / n」, its units are highlighted and the canvas moves to the chain

#### Scenario: Open on the composition
- **WHEN** the user opens the explore page
- **THEN** the 發言組成 tab is selected and the panel shows the category statistics

#### Scenario: Switch mode
- **WHEN** a chain is selected and the user selects the 攻擊 tab
- **THEN** the chain highlight and its lines are removed, the panel shows the attack table, and the canvas does not move

### Requirement: The chain card folds up
The panel SHALL have a button that folds it up to its header. The folded header SHALL keep the tabs, and in the 討論點 mode it SHALL also keep the position and the previous and next buttons, for the set of chains that the open panel steps through. The panel SHALL have a button that unfolds it again. In a window that is 700 px wide or wider, the folded panel SHALL stay at the top left. In a narrower window, the folded sheet SHALL stay at the bottom of the window.

Folding the panel SHALL pause the video. Unfolding the panel SHALL keep the video at the time where it was paused. It SHALL NOT start to play again by itself.

#### Scenario: Fold and unfold
- **WHEN** the user folds the panel, presses the next button and unfolds the panel
- **THEN** the panel shows only its header while it is folded, and after the user unfolds it, it shows the next chain

#### Scenario: Fold pauses the video
- **WHEN** the video plays at 05:00 and the user folds the panel, then unfolds it
- **THEN** the video is paused while the panel is folded, and after the unfold it is at 05:00 and is paused

### Requirement: Selecting a chain shows its lines
In the 討論點 mode, the user SHALL be able to select a chain with the previous and next buttons of the panel, with the chain list, or by a click on a unit that is part of a chain. When the user clicks a unit that is in a chain, the canvas SHALL not move, that unit SHALL be focused, and the panel SHALL step through the chains of that unit: the selected chain SHALL stay when it holds the unit, and otherwise the first chain of the unit SHALL be selected. A click on a row of the unit list in the panel SHALL NOT change the set of chains. A click on a unit that is in no chain SHALL clear the selection and the chosen unit.

When the user selects a chain with the panel, the canvas SHALL move to the chain in the part of the canvas that the panel, the mini-map and the sheet do not cover. It SHALL use the zoom of a move to a unit when the whole chain fits at that zoom, and SHALL put the chain in the middle. When the chain does not fit, the canvas SHALL zoom out until the whole chain fits, but not below the readable zoom (65 %). When the chain does not fit at the readable zoom, the canvas SHALL stay at the readable zoom with the first unit of the chain in view, and SHALL show as much of the chain as it can.

A selected chain SHALL highlight its units and SHALL fade the other text. It SHALL draw a curved line from each unit of the chain to the unit that it replies to, when that unit is in the same chain.

The panel SHALL list the units of the selected chain as a tree: each unit SHALL be indented under the unit that it replies to when that unit is in the same chain, every other unit SHALL be at the top level, and the units of one level SHALL be in time order. Each row SHALL show a role tag, the time, the speaker colour and the first words of the unit. The role tag of a unit at the top level SHALL be 問 when it is a question and 發言 when it is not. The role tag of every other unit SHALL be its link kind: 答 (answer), 追問 (follow-up) or 反駁 (rebut). The tags SHALL follow the corrections of the user. The panel SHALL NOT have a control that changes a link, a point or a verdict.

A click on a unit in that list SHALL move the canvas to that unit and focus it immediately. Escape or a click on empty canvas SHALL clear the selection and the chosen unit.

#### Scenario: Click a unit in a chain
- **WHEN** in the 討論點 mode the user clicks a unit that replies to an earlier question
- **THEN** the first chain of that unit is selected, its lines appear, the panel shows the chain and its units, and the canvas does not move

#### Scenario: Click another unit of the selected chain
- **WHEN** chain 9 is selected and the user clicks a unit on the canvas that is in chain 4 and chain 9
- **THEN** chain 9 stays selected and the panel shows it as 「2 / 2」

#### Scenario: Jump to a unit of the chain
- **WHEN** a chain of 8 units is selected and the user clicks the 6th row in the panel
- **THEN** the canvas moves to that unit and the unit is marked as the focused unit

#### Scenario: A chain as a tree
- **WHEN** A asks in a cross-examination, B answers in two units, A follows up on the first answer unit and B answers the follow-up
- **THEN** the panel shows 問 for the question; under it 答 for B's first unit, under that 追問 for A's unit, under that 答 for B's last unit; and 答 for B's second unit under the question, after the branch of the first unit

#### Scenario: A chain longer than the window
- **WHEN** on a desktop the user selects a chain whose units span one and a half window heights at the zoom of a move to a unit
- **THEN** the canvas zooms out so that the whole chain is in view, and the zoom is not below 65 %

#### Scenario: A very long chain
- **WHEN** the user selects a chain that does not fit in view even at 65 %
- **THEN** the zoom is 65 %, the first unit of the chain is in view, and the view does not show text above the chain

### Requirement: The chain panel explains the verdicts and the corrections
When the selected chain or the chain list has verdicts, the panel SHALL show a one-line legend of the verdict icons with the text 「隱含：沒有直接說，但從內容可推出答案」. The verdicts SHALL be shown as text with their icons and SHALL NOT be menus. The panel SHALL NOT have a control or a link to correct them; the user corrects them in the 討論點 tab of step 4.

#### Scenario: Legend
- **WHEN** the user selects a chain with a judged question
- **THEN** the panel shows ✓ 有回答, ◐ 隱含回答, ✕ 沒有回答 and the line that explains 隱含

#### Scenario: Read-only
- **WHEN** the user selects a chain with a judged question, in the app or on the public explore page
- **THEN** the panel shows the title, the units and the verdicts as text, and no menu, button or link that corrects them

### Requirement: Chain units are marked on the canvas
In the 討論點 mode, every unit that is part of a chain SHALL have a thin mark at its left on the canvas, in a theme colour, that does not move the text. Other modes SHALL NOT show the mark.

#### Scenario: Find chains in the transcript
- **WHEN** the user opens the 討論點 tab and no chain is selected
- **THEN** the units that belong to a chain have the mark, and a click on one of them selects its chain

#### Scenario: Other mode
- **WHEN** the user selects the 攻擊 tab
- **THEN** no unit has the chain mark

## REMOVED Requirements

### Requirement: The user can remove a wrong link in a chain
**Reason**: The corrections of connections are in step 4, not in the explore page.
**Migration**: Use 「這不是回應」 in the 討論點 tab of step 4 (`discussion-points`).

### Requirement: A removed link can be undone
**Reason**: The explore page has no control that removes a link.
**Migration**: The 討論點 tab of step 4 has the notice with 「復原」 (`discussion-points`).

### Requirement: The removed units of a chain are listed
**Reason**: The explore page has no control that removes a unit.
**Migration**: The 討論點 tab of step 4 lists the units that the user moved out of a point (`discussion-points`).

### Requirement: The user can change an answer verdict in a chain
**Reason**: The corrections of connections are in step 4, not in the explore page.
**Migration**: Change the verdict in the 討論點 tab of step 4 (`discussion-points`).

### Requirement: A changed verdict is marked
**Reason**: The explore page has no verdict menu.
**Migration**: The 討論點 tab of step 4 marks a changed verdict (`discussion-points`).
