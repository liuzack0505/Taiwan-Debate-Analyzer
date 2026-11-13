# debate-explorer Specification

## Purpose

Let the user explore an analyzed debate on one full-screen canvas: read the whole transcript as an article, see the statistics and the conclusion beside it, and show on demand how a QA chain or a conclusion idea connects units across the debate.

## Requirements

### Requirement: Each analysis has a full-screen explore page
The app SHALL have a page `/runs/<id>/explore` for each run. When the summary (step 5) is done, the header card of step 5 SHALL have a 「探索」 button that opens it, in the place and the style of the 下一步 button of the other steps. The page SHALL fill the window, SHALL NOT show the site header or the step banner, and SHALL have a link back to step 5. When the run has no finished analysis, the page SHALL say so and link back to the run instead of showing the canvas. The page SHALL NOT change any saved data.

#### Scenario: Open from the results
- **WHEN** the user presses 「探索」 in the header of step 5 of a run with a summary
- **THEN** `/runs/<id>/explore` opens full screen with the canvas, and the back link returns to step 5

#### Scenario: Run not analyzed
- **WHEN** the user opens the explore page of a run whose analysis is not done
- **THEN** the page says the analysis is not done and links back to the run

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
A panel SHALL float over the top left of the canvas, with a slightly transparent background. Its header SHALL have four tabs in this order: 發言組成, 回應鏈, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode and SHALL NOT move the canvas. Escape and a click on empty canvas SHALL clear the selection of the current mode only.

In the 回應鏈 mode, the panel SHALL show these items:
- The position of the selected chain among the chains of the run, in time order. An example is 「12 / 39」. When no chain is selected, the panel SHALL show the number of chains.
- Buttons for the previous chain and the next chain. The buttons go around in a loop: the statistics (no chain selected), chain 1, …, the last chain, and then the statistics again. From the statistics, the next button selects the first chain and the previous button selects the last chain. From the first chain, the previous button goes back to the statistics, and from the last chain the next button goes back to the statistics.
- Only the selected chain: the time, the speaker and the first words of its first unit (not more than approximately 20 characters), the number of units and, when the first unit is a judged question, its answer verdict.

When no chain is selected, the panel SHALL tell the user how to start. It SHALL also show the exchange table: for each candidate and section, the number of questions answered, answered implicitly and not answered. When the run has no reply links, the panel SHALL tell the user that the chains were not analyzed.

#### Scenario: Next chain
- **WHEN** chain 3 is selected and the user presses the next button
- **THEN** the panel shows chain 4 as 「4 / n」 and the canvas moves to it

#### Scenario: The chains go around in a loop
- **WHEN** the 回應鏈 tab shows the statistics and the user presses the previous button, then the next button, then the next button again
- **THEN** the panel shows the last chain as 「n / n」, then the statistics, then the first chain as 「1 / n」

#### Scenario: Open on the composition
- **WHEN** the user opens the explore page
- **THEN** the 發言組成 tab is selected and the panel shows the category statistics

#### Scenario: Switch mode
- **WHEN** a chain is selected and the user selects the 攻擊 tab
- **THEN** the chain highlight and its lines are removed, the panel shows the attack table, and the canvas does not move

### Requirement: The chain card folds up
The panel SHALL have a button that folds it up to its header. The folded header SHALL keep the tabs, and in the 回應鏈 mode it SHALL also keep the position and the previous and next buttons. The panel SHALL have a button that unfolds it again. The folded panel SHALL stay at the top left.

Folding the panel SHALL pause the video. Unfolding the panel SHALL keep the video at the time where it was paused. It SHALL NOT start to play again by itself.

#### Scenario: Fold and unfold
- **WHEN** the user folds the panel, presses the next button and unfolds the panel
- **THEN** the panel shows only its header while it is folded, and after the user unfolds it, it shows the next chain

#### Scenario: Fold pauses the video
- **WHEN** the video plays at 05:00 and the user folds the panel, then unfolds it
- **THEN** the video is paused while the panel is folded, and after the unfold it is at 05:00 and is paused

### Requirement: Selecting a chain shows its lines
In the 回應鏈 mode, the user SHALL be able to select a chain with the previous and next buttons of the panel, or by a click on a unit that is part of a chain. When the user selects a chain with the panel, the canvas SHALL move so that the first unit of the chain is in view. When the user selects a chain by a click on one of its units, the canvas SHALL not move and that unit SHALL be focused.

A selected chain SHALL highlight its units and SHALL fade the other text. It SHALL draw a curved line from each unit of the chain to the unit that it replies to.

The panel SHALL list the units of the selected chain (time, speaker and first words). A click on a unit in that list SHALL move the canvas to that unit and focus it immediately. Escape or a click on empty canvas SHALL clear the selection.

#### Scenario: Click a unit in a chain
- **WHEN** in the 回應鏈 mode the user clicks a unit that replies to an earlier question
- **THEN** the chain of that unit is selected, its lines appear, the panel shows the chain and its units, and the canvas does not move

#### Scenario: Jump to a unit of the chain
- **WHEN** a chain of 8 units is selected and the user clicks the 6th unit in the panel
- **THEN** the canvas moves to that unit and the unit is marked as the focused unit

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

### Requirement: A mini-map shows the whole debate
A mini-map in a corner of the window SHALL show the whole article at a small size. It SHALL show the sections, a frame for the visible part, and marks for the units that the current mode highlights: the selected chain, the source units of the selected idea, or the selected attack and its replies. A click or a drag in the mini-map SHALL move the canvas to that location.

#### Scenario: See where a chain is
- **WHEN** a chain whose units are in the 提問 and the 交叉詰問 sections is selected
- **THEN** the mini-map shows marks in both sections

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
When the canvas moves to a unit because of the panel or because of 跟隨, the canvas SHALL zoom so that the width of the transcript column fits the space between the right edge of the panel and the left edge of the mini-map, with the same margin on both sides, and SHALL put the column in the middle of that space. The unit SHALL be at the middle of the height of the canvas.

#### Scenario: Click a unit in the panel
- **WHEN** the user clicks a unit in the list of a chain
- **THEN** the transcript column is centred between the panel and the mini-map, it fills that space except for the margins, and the unit is at the middle of the height

#### Scenario: Different window widths
- **WHEN** the same click is made in a wide window and in a narrower window
- **THEN** the zoom is larger in the wide window, and in both the column is centred between the panel and the mini-map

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
