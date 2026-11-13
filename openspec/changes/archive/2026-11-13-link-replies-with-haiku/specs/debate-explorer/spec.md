## MODIFIED Requirements

### Requirement: Hovering a line shows the connection
When the user hovers on a line or focuses it, a floating card SHALL show near the pointer. The card SHALL show these items:
- The two units that the line connects: speaker, time and text.
- The kind of the link: 回答, 追問 or 反駁 (see `reply-chains`). A reply that the user changed SHALL be marked.
- When the earlier unit is a judged question for the speaker of the later unit: the answer verdict (有回答, 隱含 or 沒有回答). For 沒有回答, the card SHALL also show the non-reply type.
- When the later unit is the reaction of the asker to an answer: the follow-up kind.

The values SHALL include the changes of the user. The card SHALL go away when the pointer leaves the line.

#### Scenario: A question not answered
- **WHEN** the user hovers on the line from the reply of a candidate to a question of the opponent, and the question was judged not answered with the type 轉移話題
- **THEN** the card shows both units, 「回答」, 「沒有回答」 and 「轉移話題」

#### Scenario: A rebuttal
- **WHEN** the user hovers on the line from a closing statement to a claim of the rival
- **THEN** the card shows 「反駁」

### Requirement: The attack mode lists the attacks of a matrix cell
In the 攻擊 mode, the panel SHALL show the 「攻擊誰」 matrix. The counts SHALL be the same as the counts in the results step, with the changes of the user. Only cells with a count above zero SHALL be clickable.

A click on a cell SHALL change the panel to the list of the attacks of that attacker on that target, in time order. The list SHALL show one attack at a time, with these items:
- A 「‹ attacker → target i / n ›」 row (for example 「1 / 5」).
- The attack unit with its time.
- Every reply to the attack (each unit of the attacked candidate whose parent is the attack, of any category), with its speaker, time and category. When there is no reply, the panel SHALL tell the user that no reply was found.

The shown attack SHALL be highlighted on the canvas together with its replies, and the other text SHALL fade. A line SHALL go from each reply to the attack. The canvas SHALL move to the attack when the user selects it with the panel. A click on a reply in the panel SHALL move the canvas to that reply.

A back button in the panel body and Escape SHALL return the panel to the matrix and clear the highlight. When a correction of the user removes the last attack of the cell, the panel SHALL return to the matrix.

#### Scenario: Step through the attacks of a cell
- **WHEN** the user clicks a cell with 3 attacks and presses the next button
- **THEN** the panel shows 「2 / 3」, the second attack and its replies are highlighted with lines between them, and the canvas moves to the second attack

#### Scenario: Back to the matrix
- **WHEN** the list of a cell is shown and the user presses the back button
- **THEN** the panel shows the matrix again and no unit is highlighted
