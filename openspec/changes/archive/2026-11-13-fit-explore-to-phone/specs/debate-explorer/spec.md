## MODIFIED Requirements

### Requirement: A floating card shows one QA chain at a time
In a window that is 700 px wide or wider, a panel SHALL float over the top left of the canvas, with a slightly transparent background. It SHALL NOT be wider than the window minus its margins. In a narrower window, the panel SHALL be a bottom sheet (see "On a phone the panel is a bottom sheet"). Its header SHALL have four tabs in this order: 發言組成, 回應鏈, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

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
- **THEN** the panel shows chain 7 as 「7 / n」, its units are highlighted and the canvas moves to the chain

#### Scenario: Open on the composition
- **WHEN** the user opens the explore page
- **THEN** the 發言組成 tab is selected and the panel shows the category statistics

#### Scenario: Switch mode
- **WHEN** a chain is selected and the user selects the 攻擊 tab
- **THEN** the chain highlight and its lines are removed, the panel shows the attack table, and the canvas does not move

### Requirement: The chain card folds up
The panel SHALL have a button that folds it up to its header. The folded header SHALL keep the tabs, and in the 回應鏈 mode it SHALL also keep the position and the previous and next buttons. The panel SHALL have a button that unfolds it again. In a window that is 700 px wide or wider, the folded panel SHALL stay at the top left. In a narrower window, the folded sheet SHALL stay at the bottom of the window.

Folding the panel SHALL pause the video. Unfolding the panel SHALL keep the video at the time where it was paused. It SHALL NOT start to play again by itself.

#### Scenario: Fold and unfold
- **WHEN** the user folds the panel, presses the next button and unfolds the panel
- **THEN** the panel shows only its header while it is folded, and after the user unfolds it, it shows the next chain

#### Scenario: Fold pauses the video
- **WHEN** the video plays at 05:00 and the user folds the panel, then unfolds it
- **THEN** the video is paused while the panel is folded, and after the unfold it is at 05:00 and is paused

### Requirement: Selecting a chain shows its lines
In the 回應鏈 mode, the user SHALL be able to select a chain with the previous and next buttons of the panel, with the chain list, or by a click on a unit that is part of a chain. When the user selects a chain by a click on one of its units, the canvas SHALL not move and that unit SHALL be focused.

When the user selects a chain with the panel, the canvas SHALL move to the chain in the part of the canvas that the panel, the mini-map and the sheet do not cover. It SHALL use the zoom of a move to a unit when the whole chain fits at that zoom, and SHALL put the chain in the middle. When the chain does not fit, the canvas SHALL zoom out until the whole chain fits, but not below the readable zoom (65 %). When the chain does not fit at the readable zoom, the canvas SHALL stay at the readable zoom with the first unit of the chain in view, and SHALL show as much of the chain as it can.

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

#### Scenario: A chain longer than the window
- **WHEN** on a desktop the user selects a chain whose units span one and a half window heights at the zoom of a move to a unit
- **THEN** the canvas zooms out so that the whole chain is in view, and the zoom is not below 65 %

#### Scenario: A very long chain
- **WHEN** the user selects a chain that does not fit in view even at 65 %
- **THEN** the zoom is 65 %, the first unit of the chain is in view, and the view does not show text above the chain

### Requirement: Hovering a line shows the connection
When the user hovers on a line or focuses it, a floating card SHALL show near the pointer (or near the middle of the focused line). The card SHALL show these items:
- The two units that the line connects: speaker, time and text, with the kind of the link between them (for example 「↓ 回答」) instead of a general word.
- The kind of the link: 回答, 追問 or 反駁 (see `reply-chains`). A reply that the user changed SHALL be marked 已修改.
- When the earlier unit is a judged question for the speaker of the later unit: the answer verdict (有回答, 隱含回答 or 沒有回答) in the verdict style (see `reply-classification`). For 沒有回答, the card SHALL also show the non-reply type.
- When the later unit is the reaction of the asker to an answer: the follow-up kind.

The values SHALL include the changes of the user. The card SHALL go away when the pointer leaves the line.

The whole card SHALL be in the window. The page SHALL measure the card after it draws it, and SHALL put it right-below the pointer. When it does not fit there, the page SHALL try right-above, left-below and left-above, and SHALL push the card into the window when no place fits. The card SHALL NOT cover the focused unit when another place does not cover it. On a phone, the card SHALL NOT be wider than the window.

#### Scenario: A question not answered
- **WHEN** the user hovers on the line from the reply of a candidate to a question of the opponent, and the question was judged not answered with the type 轉移話題
- **THEN** the card shows both units, 「回答」, 「✕」 with 「沒有回答」, and 「轉移話題」

#### Scenario: A rebuttal
- **WHEN** the user hovers on the line from a closing statement to a claim of the rival
- **THEN** the card shows 「反駁」, and the arrow between the units says 「↓ 反駁」

#### Scenario: A line near the bottom of the window
- **WHEN** the user hovers on a line 40 px above the bottom of the window
- **THEN** the card is above the pointer, and the whole card is in the window

#### Scenario: The card does not hide the focused unit
- **WHEN** the card fits below the pointer, but there it covers the focused unit, and it fits above the pointer without covering it
- **THEN** the card is above the pointer

### Requirement: A mini-map shows the whole debate
In a window that is 700 px wide or wider, a mini-map in a corner of the window SHALL show the whole article at a small size. It SHALL show the sections, a frame for the visible part, and marks for the units that the current mode highlights: the selected chain, the source units of the selected idea, or the selected attack and its replies. A click or a drag in the mini-map SHALL move the canvas to that location. In a narrower window, the page SHALL NOT show the mini-map.

#### Scenario: See where a chain is
- **WHEN** a chain whose units are in the 提問 and the 交叉詰問 sections is selected
- **THEN** the mini-map shows marks in both sections

#### Scenario: No mini-map on a phone
- **WHEN** the user opens the explore page in a window 390 px wide
- **THEN** there is no mini-map

### Requirement: A move to a unit centres the transcript column
When the canvas moves to a unit because of the panel or because of 跟隨, the canvas SHALL zoom so that the width of the transcript column fits the space between the right edge of the panel and the left edge of the mini-map, with the same margin on both sides, and SHALL put the column in the middle of that space. The zoom SHALL NOT go below the readable zoom (65 %). When the column does not fit at that zoom, it SHALL start near the left edge of the space and can go past the right edge. The unit SHALL be at the middle of the height of the part of the canvas that the phone sheet does not cover.

#### Scenario: Click a unit in the panel
- **WHEN** the user clicks a unit in the list of a chain
- **THEN** the transcript column is centred between the panel and the mini-map, it fills that space except for the margins, and the unit is at the middle of the height

#### Scenario: Different window widths
- **WHEN** the same click is made in a wide window and in a narrower window
- **THEN** the zoom is larger in the wide window, and in both the column is centred between the panel and the mini-map

#### Scenario: A narrow space
- **WHEN** the space between the panel and the mini-map is too narrow for the column at 65 %
- **THEN** the zoom is 65 % and the column starts near the right edge of the panel

#### Scenario: A unit on a phone
- **WHEN** the sheet is open on a phone and the user clicks a row of a chain
- **THEN** the zoom is not below 65 % and the unit is above the sheet

## ADDED Requirements

### Requirement: On a phone the panel is a bottom sheet
In a window that is narrower than 700 px, the panel SHALL be a sheet at the bottom of the window. It SHALL use the full width and a fixed height of about half of the window, and it SHALL keep a space at the bottom for the safe area of the phone. The content of a mode SHALL scroll inside the sheet. All the modes (發言組成, 回應鏈, 攻擊, 結論, 影片) SHALL work in the sheet.

#### Scenario: The sheet on a phone
- **WHEN** the user opens the explore page in a window 390 × 844 px
- **THEN** the panel is a full-width sheet at the bottom, and the canvas is visible above it

#### Scenario: A chain on a phone
- **WHEN** the user selects the longest chain in the chain list on a phone
- **THEN** the zoom is at least 65 %, and the first unit of the chain is between the top bar and the sheet

### Requirement: The phone sheet opens and folds with its handle
The sheet SHALL have a handle at the top: a tap opens or folds the sheet, a swipe up opens it and a swipe down folds it. The fold button SHALL also open and fold it, for the keyboard and for screen readers. The folded sheet SHALL show only the handle, the tabs and the 「‹ title ›」 row of the mode.

#### Scenario: Open and fold the sheet
- **WHEN** on a phone the user folds the sheet, taps the handle and then swipes the handle down
- **THEN** only the handle, the tabs and the 「‹ title ›」 row show, then the sheet is open again, then it is folded

### Requirement: On a phone the column and the lines fit the screen
In a window that is narrower than 700 px, the transcript column SHALL be narrower than on a desktop, so that the text can be read when the column fits the width of the window. The reply lines SHALL bend less, so that they stay on the screen.

#### Scenario: Read on a phone
- **WHEN** the user opens the explore page in a window 390 px wide
- **THEN** the column fits inside the window at a zoom of at least 65 %

### Requirement: The top bar stays on one line
The top bar of the explore page SHALL stay on one line at every window width. The title SHALL be cut with 「…」 when it is too long. The back link and the zoom controls SHALL NOT wrap or shrink. In a window that is narrower than 700 px, the back link and 「全部顯示」 SHALL be icon buttons. Their names (「回到政見摘要」, 「全部顯示」) SHALL stay available to screen readers.

#### Scenario: Top bar on a phone
- **WHEN** the user opens the explore page of a run with a long video title in a window 390 px wide
- **THEN** the top bar is one line, the title ends with 「…」, and the zoom buttons are icons that are not more than 40 px high

### Requirement: The page opens with the column clear of the panel and the mini-map
When the explore page opens, the canvas SHALL put the transcript column in the space between the panel and the mini-map, with a margin on both sides, from the top of the article. It SHALL NOT zoom above 100 %. On a phone, the column SHALL fit the width of the window.

#### Scenario: Desktop at 100 %
- **WHEN** the user opens the explore page in a window 1440 × 900 px
- **THEN** the zoom is 100 %, the column starts right of the panel, and the column ends left of the mini-map

### Requirement: A unit with keyboard focus is in view
When a unit of the article gets keyboard focus and is not in the part of the canvas that the panel, the mini-map and the sheet do not cover, the canvas SHALL move the unit to the middle of the height of that part, at the same zoom. A unit that the user clicks with the mouse SHALL NOT move the canvas. The browser SHALL NOT scroll the canvas by itself when an element of the canvas gets focus.

#### Scenario: Tab to a unit under the sheet
- **WHEN** on a phone the user presses Tab and the focus moves to a unit that is under the open sheet
- **THEN** the canvas moves that unit above the sheet, and the unit shows the focus ring
