## MODIFIED Requirements

### Requirement: The chain card folds up
The panel SHALL have a button that folds it up to its header. The folded header SHALL keep the tabs, and in the 討論點 mode it SHALL also keep the title row with the title of the selected point. The panel SHALL have a button that unfolds it again. In a window that is 700 px wide or wider, the folded panel SHALL stay at the top left. In a narrower window, the folded sheet SHALL stay at the bottom of the window.

Folding the panel SHALL pause the video. Unfolding the panel SHALL keep the video at the time where it was paused. It SHALL NOT start to play again by itself.

#### Scenario: Fold and unfold
- **WHEN** point 3 is selected and the user folds the panel, then unfolds it
- **THEN** the panel shows only its header with the title of point 3 while it is folded, and after the user unfolds it, the list shows point 3 marked

#### Scenario: Fold pauses the video
- **WHEN** the video plays at 05:00 and the user folds the panel, then unfolds it
- **THEN** the video is paused while the panel is folded, and after the unfold it is at 05:00 and is paused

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

## REMOVED Requirements

### Requirement: Selecting a chain shows its lines
**Reason**: The 討論點 mode does not draw the reply lines of a point beside the transcript, does not list the units of a point as a tree, and does not have the set 「這個單位的討論點」. The graph of the point replaces them.
**Migration**: See "The 討論點 mode shows the graph of one point" and "A box and its unit in the transcript are connected".

### Requirement: A floating card shows one QA chain at a time
**Reason**: The 討論點 mode has no 「‹ ›」 row, no position such as 「12 / 39」, no statistics stop and no set 「這個單位的討論點」. The panel shows the list of step 4.
**Migration**: See "A floating panel has one tab for each mode".

## ADDED Requirements

### Requirement: A floating panel has one tab for each mode
In a window that is 700 px wide or wider, a panel SHALL float over the top left of the canvas, with a slightly transparent background. It SHALL NOT be wider than the window minus its margins. In a narrower window, the panel SHALL be a bottom sheet (see "On a phone the panel is a bottom sheet"). Its header SHALL have four tabs in this order: 發言組成, 討論點, 攻擊 and 結論. The selected tab SHALL be marked. The 發言組成 tab SHALL always be selected when the page opens.

Every part of the panel that the user steps through SHALL be one row in the form 「‹ title ›」: the previous button at the left edge, the next button at the right edge and the title in the middle. All these rows SHALL be aligned the same. The steps SHALL go around in a loop: the next button on the last item goes to the first item, and the previous button on the first item goes to the last item. When there is only one item, the row SHALL show only the title.

A change of tab SHALL clear the highlights of the earlier mode. It SHALL NOT move the canvas, except a change to or from the 討論點 tab (see "The 討論點 mode shows the graph of one point"). Escape and a click on empty canvas SHALL clear the selection of the current mode only. In the 討論點 mode they SHALL clear only the focused unit: the selected point SHALL stay.

In the 討論點 mode, one point SHALL always be selected when the run has points: the first point when the user opens the tab for the first time, and the point that was selected before when the user comes back to the tab. The title row of the mode SHALL show 「討論點」 and the title of the selected point. It SHALL NOT have a previous button, a next button or a position such as 「3 / 12」.

The panel SHALL show a list of all points in time order, which the user can scroll, as the 討論點 tab of step 4 does. Each row SHALL show the number of the point, its title and the number of units. The row of the selected point SHALL be marked. A click on a row SHALL select that point and SHALL move the canvas to the top of its graph, also when the point is already selected. The panel SHALL NOT show a tree of the units of a point, and SHALL NOT show an exchange table. The panel SHALL NOT have a control that changes a link or a point.

While the pointer is on a line or a box of the graph (or a line has the keyboard focus), the list SHALL be replaced by 「回應的是」: the units that the line or the box replies to, each with its speaker, its time and its text with the replied-to words marked, as in step 4. The height of the panel SHALL NOT change. The list SHALL come back, at the same scroll position, when the pointer leaves. A touch SHALL NOT replace the list.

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
