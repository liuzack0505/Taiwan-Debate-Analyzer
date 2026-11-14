# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The chain panel explains the verdicts and the corrections`
- TO: `### Requirement: The chain panel shows no answer verdicts`

## MODIFIED Requirements

### Requirement: A hover card shows the classification of a unit
When the pointer rests on a unit of a candidate for 1 second, a floating card SHALL appear next to the unit. The card SHALL show the speaker and the time of the unit, the category (類別) and the topic (主題), each with the confidence of the model as a percentage. The card SHALL show only the results of the classification of the unit. It SHALL NOT show results of the reply, answer or follow-up calls. When the recheck model chose the category or the topic again (see `confidence-recheck`) and the value changed, the card SHALL show the line 「Haiku 重選，Jev：」 with the value and the confidence of Jev.

#### Scenario: Rest on a unit
- **WHEN** the pointer stays on a candidate's attack unit about policy for 1 second
- **THEN** a card next to the unit shows the speaker, the time, 類別 攻擊 with its confidence and 主題 政策 with its confidence

#### Scenario: Short hover
- **WHEN** the pointer moves over a unit and leaves it before 1 second
- **THEN** no card appears

#### Scenario: A rechecked category
- **WHEN** Jev chose 防禦 with 42 %, the recheck model chose 攻擊, and the pointer rests on the unit for 1 second
- **THEN** the card shows 類別 攻擊 and the line 「Haiku 重選，Jev：防禦 42%」

### Requirement: The chain panel shows no answer verdicts
The 討論點 tab of the panel SHALL NOT show answer verdicts: not on the card of the selected chain, not on a row of the chain list, not on a row of the tree, and not as a legend of the verdict icons. The verdict of a question for a candidate is shown on the line card (see "Hovering a line shows the connection"). The panel SHALL NOT have a control or a link to correct a verdict; the user corrects them in the 討論點 tab of step 4. The exchange table of the panel, which counts the verdicts per candidate and section, is not changed.

#### Scenario: Legend
- **WHEN** the user selects a chain with a judged question
- **THEN** the card, the tree rows and the chain list show no verdict icon, no verdict count and no legend, and the line card of the answer shows the verdict

#### Scenario: Read-only
- **WHEN** the user selects a chain with a judged question, in the app or on the public explore page
- **THEN** the panel shows the title, the units and no menu, button or link that corrects a verdict

### Requirement: A floating card shows one QA chain at a time
In a window that is 700 px wide or wider, a panel SHALL float over the top left of the canvas, with a slightly transparent background. It SHALL NOT be wider than the window minus its margins. In a narrower window, the panel SHALL be a bottom sheet (see "On a phone the panel is a bottom sheet"). Its header SHALL have four tabs in this order: 發言組成, 討論點, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode and SHALL NOT move the canvas. Escape and a click on empty canvas SHALL clear the selection of the current mode only.

In the 討論點 mode, the previous and next buttons SHALL step through a set of chains. The set depends on the unit that the user chose on the canvas:
- When no unit is chosen, the set is all chains of the run, in time order. The panel SHALL show the position of the selected chain in it. An example is 「12 / 39」. When no chain is selected, the panel SHALL show the number of chains. The buttons go around in a loop: the statistics (no chain selected), chain 1, …, the last chain, and then the statistics again. From the statistics, the next button selects the first chain and the previous button selects the last chain. From the first chain, the previous button goes back to the statistics, and from the last chain the next button goes back to the statistics.
- When the user chose a unit that is in one chain or more (see "Selecting a chain shows its lines"), the set is only the chains that hold that unit, in time order. The panel SHALL show the line 「這個單位的討論點」, and the position in this set (an example is 「1 / 2」). The buttons go around in a loop in this set only, without the statistics. When the unit is in one chain, the row SHALL show only the title. The set SHALL be all chains again when no unit is chosen: after Escape, a click on empty canvas, or a click on a unit that is in no chain.

The panel SHALL also show:
- Only the selected chain: its title, the time and the speaker of its first unit, the number of units. The card SHALL NOT show answer verdicts.

When no chain is selected, the panel SHALL show a list of all chains in time order, which the user can scroll. Each row SHALL show the number of the chain, the speaker colour and the time of its first unit, its title and the number of units. A row SHALL NOT show answer verdicts. A click on a row SHALL select that chain, as the next button does. Below the list, the panel SHALL show the exchange table: for each candidate and section, the number of questions answered, answered implicitly and not answered. When the run has no discussion points, the panel SHALL tell the user that the points were not analyzed. A chain is a discussion point (see `discussion-points`).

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
