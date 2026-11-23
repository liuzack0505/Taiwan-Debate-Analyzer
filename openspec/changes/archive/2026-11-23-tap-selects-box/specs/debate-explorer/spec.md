## MODIFIED Requirements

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
