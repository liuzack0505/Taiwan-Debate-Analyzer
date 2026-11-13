# debate-explorer Specification

## Purpose

Let the user explore an analyzed debate on one full-screen canvas: read the whole transcript as an article, see the statistics and the conclusion beside it, and show on demand how a QA chain or a conclusion idea connects units across the debate.

## Requirements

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

### Requirement: The canvas can be panned and zoomed
The canvas SHALL move when the user drags it or turns the wheel, as in Figma. It SHALL zoom around the pointer when the user turns the wheel with Ctrl or ⌘ held, or pinches. The zoom SHALL go from a smallest scale that shows the whole article to a largest scale of at least 2×. The canvas SHALL have buttons to zoom in, zoom out and 「全部顯示」 (fit the whole article in the window). A move to a unit, a chain or an attack SHALL animate briefly and SHALL end at a scale at which the text can be read.

#### Scenario: Fit all
- **WHEN** the user presses 「全部顯示」
- **THEN** the whole article is visible in the window

#### Scenario: Zoom at the pointer
- **WHEN** the user holds Ctrl and turns the wheel over a paragraph
- **THEN** the canvas zooms and that paragraph stays under the pointer

### Requirement: The transcript is laid out as an article
The canvas SHALL show the whole transcript as one centered column of paragraphs in time order, like an article. The article SHALL be the only content on the canvas.

Each paragraph SHALL be one turn: consecutive units of the same speaker. A paragraph SHALL start with the name of the speaker, in the colour of the speaker, and the time of its first unit. When the sections are known, a heading SHALL mark the start of each section (申論, 提問, 交叉詰問).

Each unit SHALL be a piece of text in its paragraph and SHALL start on a new line. It SHALL have the colour of its category, with the changes of the user, and it SHALL be clickable. Units of the moderator and of other speakers SHALL have no category colour.

#### Scenario: Paragraphs follow the turns
- **WHEN** a candidate speaks three units and then the moderator speaks
- **THEN** the three units are one paragraph under the name of the candidate, and the moderator starts a new paragraph

#### Scenario: One unit per line
- **WHEN** a paragraph has three units
- **THEN** each unit starts on its own line, one under the other

#### Scenario: Only the transcript is on the canvas
- **WHEN** the user opens the explore page of a run with statistics, exchanges and a conclusion
- **THEN** the canvas shows only the article, and the statistics, the exchanges and the conclusion are in the panel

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

### Requirement: A conclusion idea links to its source units
In the 結論 mode, the panel SHALL show the conclusion (policy summary). It SHALL have a 「‹ candidate ›」 row and, under it, a 「‹ direction ›」 row for the directions (政見方向) of that candidate, with the position of the direction (for example 「2 / 3」). A change of candidate SHALL show the first direction of that candidate. The panel SHALL show the ideas of the selected direction, each with the number of its source units. When the run has no conclusion, the panel SHALL tell the user that the conclusion has not been made.

A click on an idea SHALL select it, and these things SHALL occur:
- Its source units are highlighted, and the other text fades. No lines are drawn.
- The canvas moves to the first source unit.
- The panel shows the idea and the list of its source units, with a 「‹ 第 i / n 句 ›」 row for the source units and a button to go back to the ideas. A click on a unit in the list moves the canvas to that unit.

Cancel (the button or Escape) SHALL clear the idea and return the panel to the list of ideas. It SHALL NOT move the canvas: the canvas stays at the last source unit the user looked at. A source unit that is no longer in the transcript SHALL not be shown.

#### Scenario: Switch the candidate and the direction
- **WHEN** the 結論 mode shows the last direction of the first candidate and the user presses the next direction button, then the previous candidate button
- **THEN** the panel shows the first direction of the first candidate, and then the first direction of the last candidate

#### Scenario: Idea with two sources
- **WHEN** the user selects a candidate and a direction, and clicks an idea that comes from two units
- **THEN** both units are highlighted, and the next button moves the canvas from the first unit to the second unit

#### Scenario: Cancel goes back to the conclusion
- **WHEN** the user clicks an idea, goes to its second source unit and presses cancel
- **THEN** the highlight is gone, the panel shows the ideas again, and the canvas stays at the second source unit

### Requirement: The composition mode shows the category statistics
In the 發言組成 mode, the panel SHALL show, for each candidate, the same category statistics as the results step: the number of units, the bar of categories with the percentage of each category, and the share of policy in substantive units. When the sections are known, the panel SHALL have a 「‹ section ›」 row that goes around 全部, 申論, 提問 and 交叉詰問, in place of the filter buttons of the results step. When the sections are not known, the row SHALL show only 「發言組成」. This mode SHALL NOT highlight units on the canvas.

#### Scenario: Filter by section
- **WHEN** in the 發言組成 mode the row shows 全部 and the user presses the previous button
- **THEN** the row shows 交叉詰問 and the statistics count only the units in the 交叉詰問 sections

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

### Requirement: The panel has a video tab
When the run has a YouTube video, the panel SHALL have a fifth tab 「影片」 after 結論, with the video and a 跟隨 button. The panel SHALL still open on 發言組成. When the user changes to another tab, the video SHALL be hidden and SHALL keep playing. When the run has no video, the panel SHALL have no 影片 tab.

When the YouTube player cannot load, the 影片 tab SHALL show the plain embed of the video and a note that the video does not follow the text, and no 跟隨 button. The rest of the page SHALL work.

#### Scenario: Video tab
- **WHEN** the user opens the explore page of a run with a video and chooses 影片
- **THEN** the panel shows the video and the 跟隨 button

#### Scenario: Another tab keeps playing
- **WHEN** the video plays and the user changes to 回應鏈
- **THEN** the video is hidden and keeps playing

#### Scenario: Run without a video
- **WHEN** the user opens the explore page of a run that has no video
- **THEN** the panel has the four tabs and no 影片 tab

#### Scenario: Player does not load
- **WHEN** the YouTube player script fails to load
- **THEN** the 影片 tab shows the plain embed and says that the video does not follow the text

### Requirement: A double click on a unit plays the video from it
A double click on a unit on the canvas, in every tab, or on a unit in a list of the panel SHALL play the video from the start of that unit and SHALL NOT select text. A single click SHALL do only what it does now: in 回應鏈 it selects the chain of the unit, a click in a panel list moves the canvas to the unit, and in the other modes a click on the canvas does nothing to the video. The previous and next buttons, a change of tab, a matrix cell and an idea SHALL NOT move the video.

#### Scenario: Single click on the canvas
- **WHEN** in the 發言組成 mode the user clicks a unit once
- **THEN** the video does not move

#### Scenario: Double click on the canvas
- **WHEN** the user double-clicks a unit that starts at 12:34
- **THEN** the video plays from 12:34 and no text is selected

#### Scenario: Single click on a chain unit
- **WHEN** in the 回應鏈 mode the user clicks a unit of a chain once
- **THEN** the chain is selected and the video does not move

#### Scenario: Panel list
- **WHEN** a chain is selected and the user clicks its third unit in the panel once, then double-clicks it
- **THEN** the first click moves the canvas to the unit, and the double click plays the video from its start

#### Scenario: Paging does not move the video
- **WHEN** the user presses the next button of a chain, an attack or a source unit
- **THEN** the video does not move

### Requirement: The playing unit is marked
While the video plays, the unit at the current time of the video SHALL be marked on the canvas and on the mini-map. Between two units, the last unit that started SHALL be marked. The mark SHALL be different from the highlight of the current mode and SHALL stay with it.

#### Scenario: Mark between units
- **WHEN** the video time is after the end of one unit and before the start of the next
- **THEN** the unit that started last is marked

### Requirement: The canvas can follow the video
When 跟隨 is on, the canvas SHALL move so that the playing unit stays in view when it changes. 跟隨 SHALL be on when the page opens. Pan, zoom, 全部顯示, a click on the mini-map and a move of the canvas from the panel SHALL turn it off. The 跟隨 button and a double click on a unit SHALL turn it on again. The page SHALL NOT show the time of the video outside the player.

#### Scenario: Follow the video
- **WHEN** 跟隨 is on and the video moves into the next unit, which is out of view
- **THEN** that unit is marked and the canvas moves to it

#### Scenario: Pan turns follow off
- **WHEN** the user drags the canvas while the video plays
- **THEN** 跟隨 is off, the playing unit is still marked, and the canvas does not move when the playing unit changes

#### Scenario: Turn follow on again
- **WHEN** 跟隨 is off and the user presses 跟隨
- **THEN** the canvas moves to the playing unit and follows it again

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

### Requirement: A hover card shows the classification of a unit
When the pointer rests on a unit of a candidate for 1 second, a floating card SHALL appear next to the unit. The card SHALL show the speaker and the time of the unit, the category (類別) and the topic (主題), each with the confidence of the model as a percentage. The card SHALL show only the results of the classification call of JEV. It SHALL NOT show results of the reply, answer or follow-up calls.

#### Scenario: Rest on a unit
- **WHEN** the pointer stays on a candidate's attack unit about policy for 1 second
- **THEN** a card next to the unit shows the speaker, the time, 類別 攻擊 with its confidence and 主題 政策 with its confidence

#### Scenario: Short hover
- **WHEN** the pointer moves over a unit and leaves it before 1 second
- **THEN** no card appears

### Requirement: Only candidate units under the pointer get a hover card
The card SHALL NOT appear for units of the moderator or of other speakers, and SHALL NOT appear when a unit gets keyboard focus. Units SHALL NOT have a browser tooltip.

#### Scenario: Moderator
- **WHEN** the pointer stays on a unit of the moderator for 1 second
- **THEN** no card appears

#### Scenario: Keyboard focus
- **WHEN** a unit gets keyboard focus
- **THEN** no card appears

### Requirement: The hover card shows the changes of the user
When the user changed the category or the topic of a unit, the card SHALL show the value of the user for it, and a line with the answer of the model and its confidence.

#### Scenario: Changed category
- **WHEN** the model said 攻擊 with 92% and the user changed the category to 防禦
- **THEN** the card shows 類別 防禦 and the line 「使用者改過，模型：攻擊 92%」

### Requirement: The hover card closes
The card SHALL close when the pointer leaves the unit, and when the canvas is dragged or zoomed. The card SHALL NOT open while the canvas is dragged. Only one card SHALL be open at a time.

#### Scenario: Leave the unit
- **WHEN** the card is open and the pointer leaves the unit
- **THEN** the card closes

#### Scenario: Drag the canvas
- **WHEN** the card is open and the user drags the canvas
- **THEN** the card closes and does not open again during the drag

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
