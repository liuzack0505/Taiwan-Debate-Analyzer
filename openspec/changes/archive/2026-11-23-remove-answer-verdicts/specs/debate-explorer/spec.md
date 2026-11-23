# Spec Delta

## MODIFIED Requirements

### Requirement: Each analysis has a full-screen explore page
The app SHALL have a page `/runs/<id>/explore` for each run. When the summary (step 5) is done, the header card of step 5 SHALL have a 「探索」 button that opens it, in the place and the style of the 下一步 button of the other steps. The page SHALL fill the window, SHALL NOT show the site header or the step banner, and SHALL have a link back to step 5. When the run has no finished analysis, the page SHALL say so and link back to the run instead of showing the canvas. The page SHALL NOT change saved data.

#### Scenario: Open from the results
- **WHEN** the user presses 「探索」 in the header of step 5 of a run with a summary
- **THEN** `/runs/<id>/explore` opens full screen with the canvas, and the back link returns to step 5

#### Scenario: Run not analyzed
- **WHEN** the user opens the explore page of a run whose analysis is not done
- **THEN** the page says the analysis is not done and links back to the run

#### Scenario: A correction is kept when the user goes back
- **WHEN** the user changes the category of a unit in step 4 and then opens the explore page
- **THEN** the explore page shows the changed category, and it has no control that changes it

### Requirement: A floating card shows one QA chain at a time
In a window that is 700 px wide or wider, a panel SHALL float over the top left of the canvas, with a slightly transparent background. It SHALL NOT be wider than the window minus its margins. In a narrower window, the panel SHALL be a bottom sheet (see "On a phone the panel is a bottom sheet"). Its header SHALL have four tabs in this order: 發言組成, 討論點, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode and SHALL NOT move the canvas. Escape and a click on empty canvas SHALL clear the selection of the current mode only.

In the 討論點 mode, the previous and next buttons SHALL step through a set of chains. The set depends on the unit that the user chose on the canvas:
- When no unit is chosen, the set is all chains of the run, in time order. The panel SHALL show the position of the selected chain in it. An example is 「12 / 39」. When no chain is selected, the panel SHALL show the number of chains. The buttons go around in a loop: the statistics (no chain selected), chain 1, …, the last chain, and then the statistics again. From the statistics, the next button selects the first chain and the previous button selects the last chain. From the first chain, the previous button goes back to the statistics, and from the last chain the next button goes back to the statistics.
- When the user chose a unit that is in one chain or more (see "Selecting a chain shows its lines"), the set is only the chains that hold that unit, in time order. The panel SHALL show the line 「這個單位的討論點」, and the position in this set (an example is 「1 / 2」). The buttons go around in a loop in this set only, without the statistics. When the unit is in one chain, the row SHALL show only the title. The set SHALL be all chains again when no unit is chosen: after Escape, a click on empty canvas, or a click on a unit that is in no chain.

The panel SHALL also show:
- Only the selected chain: its title, the time and the speaker of its first unit, the number of units.

When no chain is selected, the panel SHALL show a list of all chains in time order, which the user can scroll. Each row SHALL show the number of the chain, the speaker colour and the time of its first unit, its title and the number of units. A click on a row SHALL select that chain, as the next button does. The panel SHALL NOT show an exchange table. When the run has no discussion points, the panel SHALL tell the user that the points were not analyzed. A chain is a discussion point (see `discussion-points`).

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

### Requirement: Selecting a chain shows its lines
In the 討論點 mode, the user SHALL be able to select a chain with the previous and next buttons of the panel, with the chain list, or by a click on a unit that is part of a chain. When the user clicks a unit that is in a chain, the canvas SHALL not move, that unit SHALL be focused, and the panel SHALL step through the chains of that unit: the selected chain SHALL stay when it holds the unit, and otherwise the first chain of the unit SHALL be selected. A click on a row of the unit list in the panel SHALL NOT change the set of chains. A click on a unit that is in no chain SHALL clear the selection and the chosen unit.

When the user selects a chain with the panel, the canvas SHALL move to the chain in the part of the canvas that the panel, the mini-map and the sheet do not cover. It SHALL use the zoom of a move to a unit when the whole chain fits at that zoom, and SHALL put the chain in the middle. When the chain does not fit, the canvas SHALL zoom out until the whole chain fits, but not below the readable zoom (65 %). When the chain does not fit at the readable zoom, the canvas SHALL stay at the readable zoom with the first unit of the chain in view, and SHALL show as much of the chain as it can.

A selected chain SHALL highlight its units and SHALL fade the other text. It SHALL draw a curved line for each reply line of the chain (see `discussion-points`), from the unit that replies to the unit that is replied to.

The panel SHALL list the units of the selected chain as a tree: each unit SHALL be indented under the first unit of the chain that it has a line from, a unit with no line from above SHALL be at the top level, and the units of one level SHALL be in time order. Each row SHALL show the time, the speaker colour and the first words of the unit, and SHALL NOT show a role tag. The panel SHALL NOT have a control that changes a link or a point. The graph of a point with its boxes is only in the 討論點 tab of step 4.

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
- **WHEN** A asks, B answers in two units, A replies to the first answer unit without a new question, and B replies to that unit
- **THEN** the panel shows the question at the top level; under it B's first unit, under that A's unit, under that B's last unit; and B's second unit under the question, after the branch of the first unit; no row has a tag

#### Scenario: A chain longer than the window
- **WHEN** on a desktop the user selects a chain whose units span one and a half window heights at the zoom of a move to a unit
- **THEN** the canvas zooms out so that the whole chain is in view, and the zoom is not below 65 %

#### Scenario: A very long chain
- **WHEN** the user selects a chain that does not fit in view even at 65 %
- **THEN** the zoom is 65 %, the first unit of the chain is in view, and the view does not show text above the chain

### Requirement: Hovering a line shows the connection
When the user hovers on a line or focuses it, a floating card SHALL show near the pointer (or near the middle of the focused line). The card SHALL show these items:
- The two units that the line connects: speaker, time and text, with 「↓ 回應」 between them.

The card SHALL NOT show a role tag, an answer verdict or a reaction kind. The card SHALL go away when the pointer leaves the line.

The whole card SHALL be in the window. The page SHALL measure the card after it draws it, and SHALL put it right-below the pointer. When it does not fit there, the page SHALL try right-above, left-below and left-above, and SHALL push the card into the window when no place fits. The card SHALL NOT cover the focused unit when another place does not cover it. On a phone, the card SHALL NOT be wider than the window.

#### Scenario: A question not answered
- **WHEN** the user hovers on the line from the reply of a candidate to a question of the opponent, and the reply talks about another matter
- **THEN** the card shows both units with 「↓ 回應」 between them, and no chip

#### Scenario: A rebuttal
- **WHEN** the user hovers on the line from a unit of the asker that challenges an answer to that answer
- **THEN** the card shows both units with 「↓ 回應」 between them, and no chip

#### Scenario: A line near the bottom of the window
- **WHEN** the user hovers on a line 40 px above the bottom of the window
- **THEN** the card is above the pointer, and the whole card is in the window

#### Scenario: The card does not hide the focused unit
- **WHEN** the card fits below the pointer, but there it covers the focused unit, and it fits above the pointer without covering it
- **THEN** the card is above the pointer

## REMOVED Requirements

### Requirement: The chain panel shows no answer verdicts
**Reason**: No verdict exists, so the rule has no subject.
**Migration**: None.
