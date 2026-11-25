# debate-explorer Specification

## Purpose

Let the user explore an analyzed debate on one full-screen canvas: read the whole transcript as an article, see the statistics and the conclusion beside it, and show on demand how a QA chain or a conclusion idea connects units across the debate.

## Requirements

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

### Requirement: The chain card folds up
The panel SHALL have a button that folds it up to its header. The folded header SHALL keep the tabs, and in the 討論點 mode it SHALL also keep the title row with the title of the selected point. The panel SHALL have a button that unfolds it again. In a window that is 700 px wide or wider, the folded panel SHALL stay at the top left. In a narrower window, the folded sheet SHALL stay at the bottom of the window.

Folding the panel SHALL pause the video. Unfolding the panel SHALL keep the video at the time where it was paused. It SHALL NOT start to play again by itself.

#### Scenario: Fold and unfold
- **WHEN** point 3 is selected and the user folds the panel, then unfolds it
- **THEN** the panel shows only its header with the title of point 3 while it is folded, and after the user unfolds it, the list shows point 3 marked

#### Scenario: Fold pauses the video
- **WHEN** the video plays at 05:00 and the user folds the panel, then unfolds it
- **THEN** the video is paused while the panel is folded, and after the unfold it is at 05:00 and is paused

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

### Requirement: A mini-map shows the whole debate
In a window that is 700 px wide or wider, a mini-map in a corner of the window SHALL show the section of the canvas that is in view at a small size, with a frame for the visible part. A click or a drag in the mini-map SHALL move the canvas to that location. In a narrower window, the page SHALL NOT show the mini-map.

For the transcript, the mini-map SHALL show the whole article, the sections, and marks for the units that the current mode highlights: the units of the selected point, the source units of the selected idea, or the selected attack and its replies. For the graph of a point, the mini-map SHALL show each box of the graph in the colour of its speaker, and a mark for the box of the playing unit.

#### Scenario: See where a chain is
- **WHEN** in the 討論點 mode the transcript is in view and the selected point has units in the 提問 and the 交叉詰問 sections
- **THEN** the mini-map shows marks in both sections

#### Scenario: The mini-map of a graph
- **WHEN** the graph of a point with 8 units is in view
- **THEN** the mini-map shows 8 boxes in the colours of their speakers and no section of the transcript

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
- Every reply to the attack (each unit of the attacked candidate that is below the attack in the links, see `attack-details`, of any category), with its speaker, time and category. When there is no reply, the panel SHALL tell the user that no reply was found.

The shown attack SHALL be highlighted on the canvas together with its replies, and the other text SHALL fade. A line SHALL go from each reply to the attack. The canvas SHALL move to the attack when the user selects it with the panel. A click on a reply in the panel SHALL move the canvas to that reply.

A back button in the panel body and Escape SHALL return the panel to the matrix and clear the highlight. When a correction of the user removes the last attack of the cell, the panel SHALL return to the matrix.

#### Scenario: Step through the attacks of a cell
- **WHEN** the user clicks a cell with 3 attacks and presses the next button
- **THEN** the panel shows 「2 / 3」, the second attack and its replies are highlighted with lines between them, and the canvas moves to the second attack

#### Scenario: Back to the matrix
- **WHEN** the list of a cell is shown and the user presses the back button
- **THEN** the panel shows the matrix again and no unit is highlighted

### Requirement: The panel has a video tab
When the run has a YouTube video, the panel SHALL have a fifth tab 「影片」 after 結論, with the video, a 跟隨 button and, next to the button, the muted hint 「連點兩下句子開始播放影片」. The panel SHALL still open on 發言組成. When the user changes to another tab, the video SHALL be hidden and SHALL keep playing. When the run has no video, the panel SHALL have no 影片 tab.

When the YouTube player cannot load, the 影片 tab SHALL show the plain embed of the video and a note that the video does not follow the text, and no 跟隨 button and no hint. The rest of the page SHALL work.

#### Scenario: Video tab
- **WHEN** the user opens the explore page of a run with a video and chooses 影片
- **THEN** the panel shows the video, the 跟隨 button and the hint 「連點兩下句子開始播放影片」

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
A double click on a unit on the canvas, in every tab, or on a unit in a list of the panel SHALL play the video from the start of that unit and SHALL NOT select text. On a touch screen, two taps on the same unit within 350 ms SHALL count as a double click, also in a browser that does not send a double click for a double tap; the video SHALL start once, not twice. A single click SHALL do only what it does now: in 回應鏈 it selects the chain of the unit, a click in a panel list moves the canvas to the unit, and in the other modes a click on the canvas does nothing to the video. The previous and next buttons, a change of tab, a matrix cell and an idea SHALL NOT move the video.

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

#### Scenario: Double tap on a phone
- **WHEN** on a touch screen the user taps a unit twice within 350 ms
- **THEN** the video plays once from the start of the unit

#### Scenario: Two slow taps
- **WHEN** on a touch screen the user taps a unit, waits half a second and taps it again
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
When the canvas moves to a unit of the transcript because of the panel, because of the button of a box of a graph, or because of 跟隨, the canvas SHALL zoom so that the width of the transcript column fits the space between the right edge of the panel and the left edge of the mini-map, with the same margin on both sides, and SHALL put the column in the middle of that space. The zoom SHALL NOT go below the readable zoom (65 %). When the column does not fit at that zoom, it SHALL start near the left edge of the space and can go past the right edge. The unit SHALL be at the middle of the height of the part of the canvas that the phone sheet does not cover.

#### Scenario: Click a unit in the panel
- **WHEN** the user clicks a unit in the list of the attacks of a cell
- **THEN** the transcript column is centred between the panel and the mini-map, it fills that space except for the margins, and the unit is at the middle of the height

#### Scenario: Different window widths
- **WHEN** the same click is made in a wide window and in a narrower window
- **THEN** the zoom is larger in the wide window, and in both the column is centred between the panel and the mini-map

#### Scenario: A narrow space
- **WHEN** the space between the panel and the mini-map is too narrow for the column at 65 %
- **THEN** the zoom is 65 % and the column starts near the right edge of the panel

#### Scenario: A unit on a phone
- **WHEN** the sheet is open on a phone and the user clicks a source unit of an idea
- **THEN** the zoom is not below 65 % and the unit is above the sheet

### Requirement: A hover card shows the classification of a unit
When the pointer rests on a unit of a candidate for half a second, a floating card SHALL appear next to the unit. The card SHALL show the speaker and the time of the unit, the category (類別) and the topic (主題), each with the confidence of the model as a percentage. The card SHALL show only the results of the classification of the unit. It SHALL NOT show results of the reply, answer or follow-up calls. When the recheck model chose the category or the topic again (see `confidence-recheck`) and the value changed, the card SHALL show the line 「Haiku 重選，Jev：」 with the value and the confidence of Jev. When the run has a video that the page can play, the card SHALL end with the muted hint 「連點兩下從這句開始放影片」; without a video, or when the player cannot load, it SHALL NOT show the hint.

#### Scenario: Rest on a unit
- **WHEN** the pointer stays on a candidate's attack unit about policy for half a second
- **THEN** a card next to the unit shows the speaker, the time, 類別 攻擊 with its confidence and 主題 政策 with its confidence

#### Scenario: Short hover
- **WHEN** the pointer moves over a unit and leaves it before half a second
- **THEN** no card appears

#### Scenario: A rechecked category
- **WHEN** Jev chose 防禦 with 42 %, the recheck model chose 攻擊, and the pointer rests on the unit for half a second
- **THEN** the card shows 類別 攻擊 and the line 「Haiku 重選，Jev：防禦 42%」

#### Scenario: Play hint
- **WHEN** the run has a video and the pointer rests on a unit for half a second
- **THEN** the card ends with 「連點兩下從這句開始放影片」

#### Scenario: No video
- **WHEN** the run has no video and the pointer rests on a unit for half a second
- **THEN** the card has no play hint

### Requirement: Only candidate units under the pointer get a hover card
The card SHALL NOT appear for units of the moderator or of other speakers, and SHALL NOT appear when a unit gets keyboard focus. Units SHALL NOT have a browser tooltip.

#### Scenario: Moderator
- **WHEN** the pointer stays on a unit of the moderator for half a second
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

### Requirement: Chain units are marked on the canvas
In the 討論點 mode, every unit of the transcript that is part of a point SHALL have a thin mark at its left on the canvas, in a theme colour, that does not move the text. The units of the selected point SHALL be highlighted and the other text SHALL be faded. Other modes SHALL NOT show the mark. The transcript SHALL NOT draw reply lines for a point.

#### Scenario: Find chains in the transcript
- **WHEN** in the 討論點 mode the transcript is in view
- **THEN** the units that belong to a point have the mark, the units of the selected point are highlighted, and there is no line between units

#### Scenario: Other mode
- **WHEN** the user selects the 攻擊 tab
- **THEN** no unit has the chain mark

### Requirement: On a phone the panel is a bottom sheet
In a window that is narrower than 700 px, the panel SHALL be a sheet at the bottom of the window. It SHALL use the full width and a fixed height of about half of the window, and it SHALL keep a space at the bottom for the safe area of the phone. The content of a mode SHALL scroll inside the sheet. All the modes (發言組成, 討論點, 攻擊, 結論, 影片) SHALL work in the sheet.

#### Scenario: The sheet on a phone
- **WHEN** the user opens the explore page in a window 390 × 844 px
- **THEN** the panel is a full-width sheet at the bottom, and the canvas is visible above it

#### Scenario: A chain on a phone
- **WHEN** the user selects the longest point in the list on a phone
- **THEN** the zoom is at least 65 %, and the first box of the graph is between the top bar and the sheet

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

### Requirement: A floating panel has one tab for each mode
In a window that is 700 px wide or wider, a panel SHALL float over the top left of the canvas, with a slightly transparent background. It SHALL NOT be wider than the window minus its margins. In a narrower window, the panel SHALL be a bottom sheet (see "On a phone the panel is a bottom sheet"). Its header SHALL have four tabs in this order: 發言組成, 討論點, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode. It SHALL NOT move the canvas, except a change to or from the 討論點 tab (see "The 討論點 mode shows the graph of one point"). Escape and a click on empty canvas SHALL clear the selection of the current mode only. In the 討論點 mode they SHALL clear only the focused unit: the selected point SHALL stay.

In the 討論點 mode, one point SHALL always be selected when the run has points: the first point when the user opens the tab for the first time, and the point that was selected before when the user comes back to the tab. The title row of the mode SHALL show 「討論點」 and the title of the selected point. It SHALL NOT have a previous button, a next button or a position such as 「3 / 12」.

The panel SHALL show a list of all points in time order, which the user can scroll, as the 討論點 tab of step 4 does. Each row SHALL show the number of the point, its title and the number of units. The row of the selected point SHALL be marked. A click on a row SHALL select that point and SHALL move the canvas to the top of its graph, also when the point is already selected. The panel SHALL NOT show a tree of the units of a point, and SHALL NOT show an exchange table. The panel SHALL NOT have a control that changes a link or a point.

While the pointer is on a line or a box of the graph (or a line has the keyboard focus), the list SHALL be replaced by 「回應的是」: the units that the line or the box replies to, each with its speaker, its time and its text with the replied-to words marked, as in step 4. The height of the panel SHALL NOT change. The list SHALL come back, at the same scroll position, when the pointer leaves.

On a touch screen, a box or a line that the user selected with a tap (see `discussion-points`) SHALL replace the list with 「回應的是」 in the same way, until the selection ends; a tap on empty canvas SHALL end the selection. In the bottom sheet of a phone, 「回應的是」 SHALL show the whole text of each unit and the sheet SHALL scroll. A folded panel or sheet SHALL NOT open by itself; 「回應的是」 SHALL show when the user opens it while the selection lasts.

When the run has no discussion points, the panel SHALL tell the user that the points were not analyzed. A chain is a discussion point (see `discussion-points`).

#### Scenario: Open the 討論點 tab
- **WHEN** the user opens the 討論點 tab of a run with 12 points for the first time
- **THEN** the first point is selected, its row is marked in the list of 12 rows, and the title row shows its title with no previous or next button

#### Scenario: Select a point in the list
- **WHEN** the user clicks the row of point 7 in the list
- **THEN** the row of point 7 is marked, the canvas shows the graph of point 7 from its top, and the list still shows all points

#### Scenario: The replied-to units
- **WHEN** the user moves the pointer to a line from an answer to a question that has two replied-to sentences
- **THEN** the panel shows 「回應的是」 with the question, its two sentences marked, and the list is not shown; when the pointer leaves, the list is shown again

#### Scenario: Come back to the tab
- **WHEN** point 7 is selected, the user selects the 攻擊 tab and then the 討論點 tab
- **THEN** point 7 is selected again and the canvas shows its graph

#### Scenario: Open on the composition
- **WHEN** the user opens the explore page
- **THEN** the 發言組成 tab is selected and the panel shows the category statistics

#### Scenario: Switch mode
- **WHEN** the graph of a point is in view and the user selects the 攻擊 tab
- **THEN** the graph is removed, the panel shows the attack table, and the canvas shows the transcript at the first unit of that point, with no highlight

#### Scenario: Tap a box on a phone
- **WHEN** on a phone the sheet is open and the user taps the box of an answer in the graph
- **THEN** the sheet shows 「回應的是」 with the question in place of the list, and keeps it after the finger lifts; a tap on empty canvas brings the list back

#### Scenario: Tap with the sheet folded
- **WHEN** on a phone the sheet is folded and the user taps the box of an answer, then opens the sheet
- **THEN** the sheet stays folded after the tap, the replied-to words are marked in the graph, and the open sheet shows 「回應的是」

### Requirement: The 討論點 mode shows the graph of one point
In the 討論點 mode, the canvas SHALL have a second section: the graph of the selected point. The graph SHALL be the graph of the 討論點 tab of step 4 (see `discussion-points`): one box for each unit with its speaker, its time and its text (the first three lines, with a 「全文」 button for a long unit), one line for each reply, a dashed line for a setup, units of one turn in one stack, the replied-to words marked while the pointer is on a line or a box, and the 「回頭提」 buttons. The boxes SHALL NOT show the category or the topic of a unit. The graph SHALL be to the right of the transcript column, with its top at the height of the first unit of the point. Other modes SHALL NOT have this section.

When the user opens the 討論點 tab or selects a point in the panel, the canvas SHALL move to the graph, in the part of the canvas that the panel, the mini-map and the sheet do not cover. The zoom SHALL be 100 % when the width of the graph fits at 100 %. When it does not fit, the canvas SHALL zoom out until the width fits, but not below the readable zoom (65 %). When the whole graph fits in view, it SHALL be in the middle. When it does not, the top of the graph SHALL be at the top of that part and the first box SHALL be in view.

A 「回頭提」 button SHALL select the other point and SHALL move the canvas to the box of the unit that it names, with that box marked.

When the user leaves the 討論點 tab, the graph SHALL go away. When the graph was in view, the canvas SHALL move to the first unit of the selected point in the transcript. When the transcript was in view, the canvas SHALL NOT move.

#### Scenario: Enter the mode
- **WHEN** the user opens the 討論點 tab of a run whose first point has 5 units
- **THEN** the canvas shows a graph of 5 boxes, the transcript is not visible, and the zoom is 100 %

#### Scenario: A wide graph
- **WHEN** the user selects a point whose graph does not fit the width of the free part at 65 %
- **THEN** the zoom is 65 %, the top of the graph is in view, and the first box is in view

#### Scenario: A reference to another point
- **WHEN** a box of point 2 has the button 「回頭提：捷運的經費」 and the user presses it
- **THEN** point 1 (捷運的經費) is selected in the panel, the canvas shows its graph, and the box of the named unit is marked and in view

#### Scenario: Leave the mode
- **WHEN** the graph of point 4 is in view and the user selects the 結論 tab
- **THEN** the canvas shows the transcript with the first unit of point 4 in view, and there is no graph

#### Scenario: Leave the mode from the transcript
- **WHEN** in the 討論點 mode the transcript is in view, 跟隨 is on, and the user selects the 影片 tab
- **THEN** the canvas does not move, 跟隨 stays on, and there is no graph

### Requirement: Only one section of the canvas is visible
The canvas SHALL show only one section at a time: the transcript or the graph of a point. The section that is not in view SHALL NOT be visible at any zoom or position, and its controls SHALL NOT get the pointer or the keyboard focus. The page SHALL fade from one section to the other when the canvas moves between them.

Pan and zoom SHALL stay in the section in view: the user SHALL NOT be able to move the section out of the part of the canvas that is not covered by more than a small margin. The smallest zoom SHALL be the zoom at which the section in view fits the window (but not above 50 %). 「全部顯示」 SHALL fit the section in view.

#### Scenario: Pan away from the graph
- **WHEN** the graph of a point is in view and the user drags the canvas far to the right, toward the transcript
- **THEN** the canvas stops near the edge of the graph and the transcript does not show

#### Scenario: Zoom out in the transcript
- **WHEN** in the 討論點 mode the transcript is in view and the user zooms out to the smallest zoom
- **THEN** the whole article is in view and no graph shows

#### Scenario: Fit all in the graph
- **WHEN** the graph of a point is in view and the user presses 「全部顯示」
- **THEN** the whole graph is in view and the transcript does not show

### Requirement: A box and its unit in the transcript are connected
Each box of the graph SHALL have a button with an icon and no text (its name for screen readers: 「在逐字稿看」). The button SHALL move the canvas to that unit in the transcript and SHALL mark it as the focused unit. The mode SHALL stay 討論點, and the units of the selected point SHALL stay highlighted in the transcript. The page SHALL NOT show another control to go back to the graph.

In the 討論點 mode, a click on a unit of the transcript that is part of a point SHALL move the canvas to the box of that unit in the graph and SHALL mark that box. The selected point SHALL stay when it holds the unit; if it does not, the first point that holds the unit SHALL be selected. A click on a unit that is in no point SHALL only mark it as the focused unit. A double click on a unit SHALL play the video from it (see "A double click on a unit plays the video from it") and SHALL NOT move the canvas to the graph.

The transcript section SHALL keep the hover card of a unit, the double click and 跟隨 in the 討論點 mode.

#### Scenario: From a box to the transcript
- **WHEN** the graph of point 3 is in view and the user presses the icon button of the box of unit s40
- **THEN** the canvas shows the transcript with s40 in view and focused, the units of point 3 are highlighted, and the graph does not show

#### Scenario: From the transcript back to the box
- **WHEN** after that the user clicks unit s42, which is in point 3
- **THEN** the canvas shows the graph of point 3 with the box of s42 marked and in view

#### Scenario: A unit of another point
- **WHEN** point 3 is selected, the transcript is in view, and the user clicks a unit that is only in point 5
- **THEN** point 5 is selected in the panel and the canvas shows its graph with the box of that unit marked

#### Scenario: A unit in no point
- **WHEN** in the 討論點 mode the transcript is in view and the user clicks a unit that is in no point
- **THEN** that unit is focused, the canvas does not move, and point 3 stays selected

#### Scenario: Double click in the transcript
- **WHEN** in the 討論點 mode the transcript is in view and the user double-clicks a unit of point 3
- **THEN** the video plays from that unit and the transcript stays in view

### Requirement: The graph works with the video
In the graph, the time of a box SHALL be a button that plays the video from that unit when the run has a video that can be controlled. The box of the playing unit SHALL have a mark. The canvas SHALL NOT follow the video while the graph is in view; 跟隨 SHALL work again in the transcript.

#### Scenario: Play from a box
- **WHEN** the graph is in view and the user presses the time 12:30 of a box
- **THEN** the video plays from 12:30 and that box has the playing mark

#### Scenario: The video leaves the point
- **WHEN** the graph is in view, 跟隨 is on, and the video moves to a unit that is not in the point
- **THEN** the canvas does not move and no box has the playing mark
