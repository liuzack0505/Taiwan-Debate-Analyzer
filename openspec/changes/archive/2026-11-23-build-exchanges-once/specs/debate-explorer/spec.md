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
- **WHEN** the user changes a verdict in the 討論點 tab of step 4 and then opens the explore page
- **THEN** the explore page shows the changed verdict, and it has no control that changes it

### Requirement: Selecting a chain shows its lines
In the 討論點 mode, the user SHALL be able to select a chain with the previous and next buttons of the panel, with the chain list, or by a click on a unit that is part of a chain. When the user clicks a unit that is in a chain, the canvas SHALL not move, that unit SHALL be focused, and the panel SHALL step through the chains of that unit: the selected chain SHALL stay when it holds the unit, and otherwise the first chain of the unit SHALL be selected. A click on a row of the unit list in the panel SHALL NOT change the set of chains. A click on a unit that is in no chain SHALL clear the selection and the chosen unit.

When the user selects a chain with the panel, the canvas SHALL move to the chain in the part of the canvas that the panel, the mini-map and the sheet do not cover. It SHALL use the zoom of a move to a unit when the whole chain fits at that zoom, and SHALL put the chain in the middle. When the chain does not fit, the canvas SHALL zoom out until the whole chain fits, but not below the readable zoom (65 %). When the chain does not fit at the readable zoom, the canvas SHALL stay at the readable zoom with the first unit of the chain in view, and SHALL show as much of the chain as it can.

A selected chain SHALL highlight its units and SHALL fade the other text. It SHALL draw a curved line for each reply line of the chain (see `discussion-points`), from the unit that replies to the unit that is replied to.

The panel SHALL list the units of the selected chain as a tree: each unit SHALL be indented under the first unit of the chain that it has a line from, a unit with no line from above SHALL be at the top level, and the units of one level SHALL be in time order. Each row SHALL show the time, the speaker colour and the first words of the unit, and SHALL NOT show a role tag. The panel SHALL NOT have a control that changes a link, a point or a verdict. The graph of a point with its boxes is only in the 討論點 tab of step 4.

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
- The two units that the line connects: speaker, time and text, with 「↓ 回應」 between them. The card SHALL NOT show a role tag.
- When the later unit is a response and the upper unit, or the nearest unit above it in the links, is a judged question of another speaker: the answer verdict of that question for the speaker of the later unit (有回答, 隱含回答 or 沒有回答) in the verdict style (see `reply-classification`). For 沒有回答, the card SHALL also show the non-reply type.
- When the later unit is a reaction with a kind: the kind (接受, 質疑 or 再問).

The values SHALL include the changes of the user. The card SHALL go away when the pointer leaves the line.

The whole card SHALL be in the window. The page SHALL measure the card after it draws it, and SHALL put it right-below the pointer. When it does not fit there, the page SHALL try right-above, left-below and left-above, and SHALL push the card into the window when no place fits. The card SHALL NOT cover the focused unit when another place does not cover it. On a phone, the card SHALL NOT be wider than the window.

#### Scenario: A question not answered
- **WHEN** the user hovers on the line from the reply of a candidate to a question of the opponent, and the question was judged not answered with the type 轉移話題
- **THEN** the card shows both units, 「回應」, 「✕」 with 「沒有回答」, and 「轉移話題」

#### Scenario: A rebuttal
- **WHEN** the user hovers on the line from a unit of the asker that challenges an answer to that answer
- **THEN** the card shows 「反應」 with 「質疑回答」, and the arrow between the units says 「↓ 反應」

#### Scenario: A line near the bottom of the window
- **WHEN** the user hovers on a line 40 px above the bottom of the window
- **THEN** the card is above the pointer, and the whole card is in the window

#### Scenario: The card does not hide the focused unit
- **WHEN** the card fits below the pointer, but there it covers the focused unit, and it fits above the pointer without covering it
- **THEN** the card is above the pointer

### Requirement: The attack mode lists the attacks of a matrix cell
In the 攻擊 mode, the panel SHALL show the 「攻擊誰」 matrix. The counts SHALL be the same as the counts in the results step, with the changes of the user. Only cells with a count above zero SHALL be clickable.

A click on a cell SHALL change the panel to the list of the attacks of that attacker on that target, in time order. The list SHALL show one attack at a time, with these items:
- A 「‹ attacker → target i / n ›」 row (for example 「1 / 5」).
- The attack unit with its time.
- Every reply to the attack (each unit of the attacked candidate that is below the attack in the links, see `attack-details`, of any category), with its speaker, time and category. When there is no reply, the panel SHALL tell the user that no reply was found.

The shown attack SHALL be highlighted on the canvas together with its replies, and the other text SHALL fade. A line SHALL go from each reply to the attack. The canvas SHALL move to the attack when the user selects it with the panel. A click on a reply in the panel SHALL move the canvas to that reply.

A back button in the panel body and Escape SHALL return the panel to the matrix and clear the highlight. When a correction of the user removes the last attack of the cell, the panel SHALL return to the matrix.

#### Scenario: Step through the attacks of a cell
- **WHEN** the user clicks a cell with 3 attacks and presses the next button
- **THEN** the panel shows 「2 / 3」, the second attack and its replies are highlighted with lines between them, and the canvas moves to the second attack

#### Scenario: Back to the matrix
- **WHEN** the list of a cell is shown and the user presses the back button
- **THEN** the panel shows the matrix again and no unit is highlighted
