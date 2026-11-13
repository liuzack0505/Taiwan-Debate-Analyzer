## MODIFIED Requirements

### Requirement: Each analysis has a full-screen explore page
The app SHALL have a page `/runs/<id>/explore` for each run. When the summary (step 5) is done, the header card of step 5 SHALL have a 「探索」 button that opens it, in the place and the style of the 下一步 button of the other steps. The page SHALL fill the window, SHALL NOT show the site header or the step banner, and SHALL have a link back to step 5. When the run has no finished analysis, the page SHALL say so and link back to the run instead of showing the canvas. The page SHALL save only the corrections that the user makes in the 回應鏈 mode (a removed reply link, its undo, and a changed answer verdict). It SHALL NOT change other saved data.

#### Scenario: Open from the results
- **WHEN** the user presses 「探索」 in the header of step 5 of a run with a summary
- **THEN** `/runs/<id>/explore` opens full screen with the canvas, and the back link returns to step 5

#### Scenario: Run not analyzed
- **WHEN** the user opens the explore page of a run whose analysis is not done
- **THEN** the page says the analysis is not done and links back to the run

#### Scenario: A correction is kept when the user goes back
- **WHEN** the user removes a link in the 回應鏈 mode and at once clicks the link back to step 5
- **THEN** the correction is saved, and the results step uses it

### Requirement: A floating card shows one QA chain at a time
A panel SHALL float over the top left of the canvas, with a slightly transparent background. Its header SHALL have four tabs in this order: 發言組成, 回應鏈, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens. On a narrow screen, the panel SHALL NOT be wider than the window minus its margins.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode and SHALL NOT move the canvas. Escape and a click on empty canvas SHALL clear the selection of the current mode only.

In the 回應鏈 mode, the panel SHALL show these items:
- The position of the selected chain among the chains of the run, in time order. An example is 「12 / 39」. When no chain is selected, the panel SHALL show the number of chains.
- Buttons for the previous chain and the next chain. The buttons go around in a loop: the statistics (no chain selected), chain 1, …, the last chain, and then the statistics again. From the statistics, the next button selects the first chain and the previous button selects the last chain. From the first chain, the previous button goes back to the statistics, and from the last chain the next button goes back to the statistics.
- Only the selected chain: the time, the speaker and the first words of its first unit (not more than approximately 20 characters), the number of units and, when units of the chain are judged questions, a summary of their answer verdicts (the number of each verdict, with its icon).

When no chain is selected, the panel SHALL show a list of all chains in time order, which the user can scroll. Each row SHALL show the number of the chain, the speaker colour, the time and the first words of its first unit, the icons and numbers of its verdicts, and the number of units. A click on a row SHALL select that chain, as the next button does. Below the list, the panel SHALL show the exchange table: for each candidate and section, the number of questions answered, answered implicitly and not answered. When the run has no reply links, the panel SHALL tell the user that the chains were not analyzed.

#### Scenario: Next chain
- **WHEN** chain 3 is selected and the user presses the next button
- **THEN** the panel shows chain 4 as 「4 / n」 and the canvas moves to it

#### Scenario: The chains go around in a loop
- **WHEN** the 回應鏈 tab shows the statistics and the user presses the previous button, then the next button, then the next button again
- **THEN** the panel shows the last chain as 「n / n」, then the statistics, then the first chain as 「1 / n」

#### Scenario: Jump to a chain from the list
- **WHEN** no chain is selected and the user clicks the row of chain 7 in the list
- **THEN** the panel shows chain 7 as 「7 / n」, its units are highlighted and the canvas moves to its first unit

#### Scenario: Open on the composition
- **WHEN** the user opens the explore page
- **THEN** the 發言組成 tab is selected and the panel shows the category statistics

#### Scenario: Switch mode
- **WHEN** a chain is selected and the user selects the 攻擊 tab
- **THEN** the chain highlight and its lines are removed, the panel shows the attack table, and the canvas does not move

### Requirement: Selecting a chain shows its lines
In the 回應鏈 mode, the user SHALL be able to select a chain with the previous and next buttons of the panel, with the chain list, or by a click on a unit that is part of a chain. When the user selects a chain with the panel, the canvas SHALL move so that the first unit of the chain is in view. When the user selects a chain by a click on one of its units, the canvas SHALL not move and that unit SHALL be focused.

A selected chain SHALL highlight its units and SHALL fade the other text. It SHALL draw a curved line from each unit of the chain to the unit that it replies to.

The panel SHALL list the units of the selected chain as a tree: each unit SHALL be indented under the unit that it replies to, and the replies to one unit SHALL be in time order. Each row SHALL show a role tag, the time, the speaker colour and the first words of the unit. The role tag of the first unit SHALL be 問 when it is a question and 發言 when it is not. The role tag of every other unit SHALL be its link kind: 答 (answer), 追問 (follow-up) or 反駁 (rebut). The tags SHALL follow the corrections of the user at once.

A click on a unit in that list SHALL move the canvas to that unit and focus it immediately. Escape or a click on empty canvas SHALL clear the selection.

#### Scenario: Click a unit in a chain
- **WHEN** in the 回應鏈 mode the user clicks a unit that replies to an earlier question
- **THEN** the chain of that unit is selected, its lines appear, the panel shows the chain and its units, and the canvas does not move

#### Scenario: Jump to a unit of the chain
- **WHEN** a chain of 8 units is selected and the user clicks the 6th row in the panel
- **THEN** the canvas moves to that unit and the unit is marked as the focused unit

#### Scenario: A chain as a tree
- **WHEN** A asks in a cross-examination, B answers in two units, A follows up on the first answer unit and B answers the follow-up
- **THEN** the panel shows 問 for the question; under it 答 for B's first unit, under that 追問 for A's unit, under that 答 for B's last unit; and 答 for B's second unit under the question, after the branch of the first unit

### Requirement: Hovering a line shows the connection
When the user hovers on a line or focuses it, a floating card SHALL show near the pointer. The card SHALL show these items:
- The two units that the line connects: speaker, time and text, with the kind of the link between them (for example 「↓ 回答」) instead of a general word.
- The kind of the link: 回答, 追問 or 反駁 (see `reply-chains`). A reply that the user changed SHALL be marked 已修改.
- When the earlier unit is a judged question for the speaker of the later unit: the answer verdict (有回答, 隱含回答 or 沒有回答) in the verdict style (see `reply-classification`). For 沒有回答, the card SHALL also show the non-reply type.
- When the later unit is the reaction of the asker to an answer: the follow-up kind.

The values SHALL include the changes of the user. The card SHALL go away when the pointer leaves the line.

#### Scenario: A question not answered
- **WHEN** the user hovers on the line from the reply of a candidate to a question of the opponent, and the question was judged not answered with the type 轉移話題
- **THEN** the card shows both units, 「回答」, 「✕」 with 「沒有回答」, and 「轉移話題」

#### Scenario: A rebuttal
- **WHEN** the user hovers on the line from a closing statement to a claim of the rival
- **THEN** the card shows 「反駁」, and the arrow between the units says 「↓ 反駁」

## ADDED Requirements

### Requirement: The user can remove a wrong link in a chain
In the 回應鏈 mode, when the user selects a row of the chain tree that has a parent (a click on the row, or on the unit on the canvas), the row SHALL show a button 「這不是回應」. The button SHALL save the correction that the unit replies to no unit (see `reply-chains`). The unit SHALL leave the chain at once: its row, its line and its highlight SHALL go away, and its own replies SHALL stay linked to it. The first unit of a chain SHALL NOT have the button.

#### Scenario: Remove a link
- **WHEN** a chain of 5 units is selected, the user clicks the row of a reply and presses 「這不是回應」
- **THEN** the correction is saved, the chain shows 4 units, and the unit is not highlighted on the canvas

#### Scenario: Keyboard
- **WHEN** the user moves the focus to a row with Tab, presses Enter, presses Tab and presses Enter
- **THEN** the row is selected, the focus moves to 「這不是回應」, and the link is removed

### Requirement: A removed link can be undone
After a removal, the panel SHALL show a notice with the first words of the unit and a 「復原」 button, also when the chain is no longer a chain. The notice SHALL stay in view when the panel scrolls, and the focus SHALL move to its button. 「復原」 SHALL remove the correction and select the chain of the unit again.

#### Scenario: Notice
- **WHEN** the user removes a unit from a chain
- **THEN** the notice 「已把「…」移出回應鏈。」 with 「復原」 shows and has the focus

#### Scenario: Undo with the notice
- **WHEN** the user removes the only reply of a chain of 2 units and presses 「復原」 in the notice
- **THEN** the panel showed the list of chains after the removal, and after 「復原」 the chain is selected again with its 2 units and no correction is saved for the unit

### Requirement: The removed units of a chain are listed
Under the tree, the panel SHALL list the units that the user removed from the chain (units with the correction 'no parent' whose parent from the model is in the chain), each with the mark 已修改 and a 「復原」 button. The list SHALL come from the saved corrections. A row whose link the user changed to another unit SHALL show 已修改 and a 「復原」 button that puts back the link of the model.

#### Scenario: Undo after a reload
- **WHEN** the user removed a unit from a chain, opens the page again and selects that chain
- **THEN** the unit is listed under 「你移出這條鏈的單位」 with 已修改, and its 「復原」 button puts it back into the tree

### Requirement: The user can change an answer verdict in a chain
In the chain tree, the verdict of a question for a candidate SHALL show on the first row of that candidate under the question. When the candidate has no row under the question, it SHALL show on the row of the question. The verdict SHALL name the candidate and SHALL be a menu with 有回答, 隱含回答 and 沒有回答. A change SHALL be saved as a correction of the judgment (see `reply-classification`).

#### Scenario: Change a verdict
- **WHEN** the model judged a question not answered by 陳美玲 and the user chooses 隱含回答 on the row of her answer
- **THEN** the correction is saved and the row shows ◐ 隱含回答

#### Scenario: Verdict on the answer
- **WHEN** a media question has a four-unit answer by 陳美玲
- **THEN** her verdict shows once, on the first of the four rows

### Requirement: A changed verdict is marked
A verdict that the user changed SHALL show 已修改, and its menu SHALL mark the value of the model with 「（模型）」. Choosing the value of the model again SHALL remove the correction and the mark.

#### Scenario: Changed
- **WHEN** the user changed a verdict from 沒有回答 to 隱含回答
- **THEN** the row shows 已修改 and the menu shows 「沒有回答（模型）」

#### Scenario: Back to the model
- **WHEN** the user chooses the value of the model again
- **THEN** the correction is removed and 已修改 goes away

### Requirement: The chain panel explains the verdicts and the corrections
When the selected chain or the chain list has verdicts, the panel SHALL show a one-line legend of the verdict icons with the text 「隱含：沒有直接說，但從內容可推出答案」. Above the tree, a short line SHALL tell the user to click a unit to see it in the transcript and to press 「這不是回應」 for a wrong link.

#### Scenario: Legend
- **WHEN** the user selects a chain with a judged question
- **THEN** the panel shows ✓ 有回答, ◐ 隱含回答, ✕ 沒有回答 and the line that explains 隱含

### Requirement: Chain units are marked on the canvas
In the 回應鏈 mode, every unit that is part of a chain SHALL have a thin mark at its left on the canvas, in a theme colour, that does not move the text. Other modes SHALL NOT show the mark.

#### Scenario: Find chains in the transcript
- **WHEN** the user opens the 回應鏈 tab and no chain is selected
- **THEN** the units that belong to a chain have the mark, and a click on one of them selects its chain

#### Scenario: Other mode
- **WHEN** the user selects the 攻擊 tab
- **THEN** no unit has the chain mark
