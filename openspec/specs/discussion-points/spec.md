# discussion-points Specification

## Purpose
Groups the units of a debate by discussion point, so that each connection the user reads holds one thing that the speakers exchanged on, and lets the user correct the groups.

## Requirements

### Requirement: The analysis finds the discussion points of the debate
After the reply links, the analysis SHALL send one request to the link model with the whole transcript. The answer SHALL give the discussion points: each point has a title and the units that are about that one thing, from any section. A unit SHALL be in each point that it speaks about or replies to, so a unit MAY be in several points. A unit SHALL NOT be in a point for a thing that it only names. Greetings, procedure and general criticism SHALL be in no point.

#### Scenario: Same thing far apart
- **WHEN** a candidate talks about school lunch in a statement and the rival answers it in a later cross-examination
- **THEN** both units are in one point with a title that names school lunch

#### Scenario: One unit about two things
- **WHEN** a candidate answers the question about school lunch and the question about the airport move in one unit
- **THEN** that unit is in both points

#### Scenario: The talk moves on
- **WHEN** a unit replies to a unit about the airport move but speaks only about a new debate date
- **THEN** it is not in the point of the airport move

#### Scenario: Only one speaker
- **WHEN** only one candidate talks about a plan and nobody replies
- **THEN** those units are in no point

### Requirement: One point holds one concrete thing
A point SHALL be about one concrete thing and SHALL NOT be a broad theme. Two different things under one theme SHALL be two points. When a moderator or media turn asks several sub-questions, each sub-question and the units that answer it SHALL be one point.

#### Scenario: Two things under one theme
- **WHEN** the candidates argue about the consent threshold of urban renewal and, later, about the disclosure of unsafe buildings
- **THEN** there are two points

#### Scenario: Media turn with sub-questions
- **WHEN** a media asker asks about seismic risk checks and about the city stepping in when owners disagree, and each candidate answers both
- **THEN** there is one point for each sub-question with the answers to it

### Requirement: The points are checked
The system SHALL check the answer of the model. A unit SHALL exist and SHALL NOT be skipped content. A unit that is listed twice in one point SHALL count once; a unit in two points SHALL stay in both. A moderator or media unit SHALL be in a point only when its act is question. A point SHALL have a title, two units or more, and two speakers or more. When the answer fails the check, the system SHALL ask once more with the reasons, and then SHALL keep the valid points.

#### Scenario: Unknown unit
- **WHEN** the model lists a unit id that is not in the debate and gives the same answer after the retry
- **THEN** that id is dropped and the other units of the point are kept

#### Scenario: Unit in two points
- **WHEN** the model lists one unit in two points
- **THEN** both points keep the unit

#### Scenario: Point that became too small
- **WHEN** a point has two units and one of them is dropped by the check
- **THEN** the point is dropped

#### Scenario: Procedural unit
- **WHEN** the model puts a procedural unit of the moderator in a point
- **THEN** that unit is not in the point

### Requirement: The points have ids and are saved
The system SHALL save the points in the analysis, in order of the time of their first unit, each with an id, its title and its units. The pass SHALL be complete when the list is saved, also when it is empty.

#### Scenario: Saved
- **WHEN** the analysis is done
- **THEN** the saved analysis has the list of points

#### Scenario: No point
- **WHEN** the model finds no point
- **THEN** an empty list is saved and the pass is not sent again on continue

### Requirement: Points without the link model
Without an OpenRouter key, or in mock mode, the system SHALL make the points from the reply links with a fixed rule and SHALL NOT send a request: the units that the links connect are one point, with the first words of the first unit as the title.

#### Scenario: Sample in mock mode
- **WHEN** the sample is analyzed in mock mode
- **THEN** it has points and no request is sent

### Requirement: A connection is one discussion point
A chain SHALL be the units of one discussion point in order of time, with the title of the point, after the corrections of the user. A unit that is in several points SHALL be in the chain of each. In a chain, a unit SHALL be shown under the unit that it replies to only when that unit is in the same point. Every other unit SHALL be at the top level in order of time. A point with one unit or none SHALL NOT be a chain in the explore page, the bundle or the public page.

#### Scenario: Reply inside the point
- **WHEN** a point holds a question, the answer that links to it and a later unit by the asker with no link
- **THEN** the answer is under the question and the later unit is at the top level after them

#### Scenario: Parent in another point
- **WHEN** a unit of a point replies to a unit of another point
- **THEN** the unit is at the top level of its point and its link kind is unchanged

### Requirement: The user can correct the points of a unit
The user SHALL be able to put a unit into a point and to take a unit out of a point. A unit SHALL be able to be in several points or in none. The change SHALL be saved as a correction that holds the points of the unit, apart from the model's value, and the chains SHALL follow at once. When the points of the unit are again those that the model gave, the correction SHALL be removed.

#### Scenario: Add a second point
- **WHEN** a unit is in point 3 and the user also checks point 5 for it
- **THEN** the correction is saved, and point 3 and point 5 both show the unit at its place in time

#### Scenario: Take out of one point
- **WHEN** a unit is in point 3 and point 5 and the user unchecks point 3
- **THEN** point 3 does not show the unit and point 5 still shows it

#### Scenario: Take out of all points
- **WHEN** the user unchecks every point of a unit
- **THEN** the unit is in no point and its reply link is unchanged

#### Scenario: Add a unit
- **WHEN** the user checks a point for a unit that is in no point
- **THEN** the unit is in that point

#### Scenario: Back to the model
- **WHEN** the user checks and unchecks until the unit has the points that the model gave
- **THEN** no correction is kept for the unit

### Requirement: The user can change the title of a point
The user SHALL be able to change the title of a point. The change SHALL be saved as a correction. An empty title or the model's title SHALL remove the correction.

#### Scenario: New title
- **WHEN** the user changes the title 「都更」 to 「都更的同意門檻」
- **THEN** the new title shows in step 4 and in the explore page, and the model's title is unchanged in the saved analysis

### Requirement: The 討論點 tab lists the points and shows one point
The 討論點 tab of step 4 SHALL list the points in time order, each with its number, title, number of units and a summary of its answer verdicts, and then a row 「不在討論點的單位」 for the candidate units in no point. The selected point SHALL show its title and its units as a tree. Each unit row SHALL show a role tag (問, 發言, 答, 追問 or 反駁), the speaker, the time and the text. The time SHALL open the video at that unit as the unit list does.

#### Scenario: Select a point
- **WHEN** the user clicks point 4 in the list
- **THEN** the title and the units of point 4 show, and point 4 is marked in the list

#### Scenario: First open
- **WHEN** the user opens the tab of an analysis with points
- **THEN** the first point is selected

#### Scenario: No reply analysis
- **WHEN** the analysis has no points
- **THEN** the tab tells the user to do the reply passes again

### Requirement: Each unit row has one checklist for its points
Each unit row in the 討論點 tab SHALL have one button 「討論點」 with the number of points of the unit. The button SHALL open a checklist of all points by number and title, with the points of the unit checked. A change of a checkbox SHALL be saved at once. The rows of 「不在討論點的單位」 SHALL have the same checklist. A unit whose points the user changed SHALL show 已修改 and a 「復原」 button that puts back the model's points. Under a point, the tab SHALL list the units that the user took out of it, each with 「復原」.

#### Scenario: Checklist
- **WHEN** the user opens the checklist of a unit that is in point 2 and point 6
- **THEN** the button shows 「討論點 2」, point 2 and point 6 are checked and every other point is not

#### Scenario: Keyboard
- **WHEN** the focus is on the button and the user presses Enter, moves with the arrow keys and presses Space on point 4
- **THEN** point 4 is checked and saved, and Escape closes the checklist with the focus back on the button

#### Scenario: Undo after a reload
- **WHEN** the user took a unit out of point 2, opens the page again and selects point 2
- **THEN** the unit is under 「你移出這個討論點的單位」 with 已修改 and 「復原」

### Requirement: A change of points can be undone at once
After the user takes a unit out of the point that is shown, the tab SHALL show a notice with the first words of the unit and a 「復原」 button that puts back the points the unit had before. The notice SHALL stay in view when the page scrolls, and the focus SHALL move to its button when the checklist closes.

#### Scenario: Notice
- **WHEN** the user unchecks the shown point in the checklist of a unit and closes the checklist
- **THEN** the unit leaves the list, a notice with 「復原」 shows and has the focus, and 「復原」 puts the unit back

### Requirement: The 討論點 tab corrects reply links and answer verdicts
A unit row that replies to a unit of the same point SHALL offer 「這不是回應」, which saves the correction that the unit replies to no unit (see `reply-chains`); the unit SHALL stay in the point. The verdict of a question for a candidate SHALL show on the first row of that candidate under the question, or on the row of the question, as a menu with 有回答, 隱含回答 and 沒有回答. A changed verdict SHALL show 已修改, and its menu SHALL mark the model's value with 「（模型）」.

#### Scenario: Not a reply
- **WHEN** the user presses 「這不是回應」 on an answer row
- **THEN** the row moves to the top level of the point, shows 已修改 and 「復原」, and its role tag is 發言

#### Scenario: Change a verdict
- **WHEN** the model judged a question not answered and the user chooses 隱含回答
- **THEN** the correction is saved, the row shows ◐ 隱含回答 and 已修改

### Requirement: The 討論點 tab explains itself
The tab SHALL show one line that says each point holds one thing, that a unit can be in several points, and that the checklist of a row corrects a wrong unit. When the points have verdicts, it SHALL show the legend of the verdict icons with the text 「隱含：沒有直接說，但從內容可推出答案」.

#### Scenario: Hint
- **WHEN** the user opens the tab
- **THEN** the line 「每個討論點只談一件事，一個單位可以屬於多個討論點。放錯的單位用右邊的「討論點」勾選或取消。」 shows above the points

### Requirement: The downloads give the points of each unit
The downloaded CSV and JSON SHALL give, for each unit, the titles of its points after the corrections, and nothing when the unit is in no point.

#### Scenario: CSV
- **WHEN** the user downloads the CSV of an analysis with points
- **THEN** each row has a `points` column with the titles joined with 「；」, or an empty value

#### Scenario: JSON
- **WHEN** the user downloads the JSON of an analysis with points
- **THEN** it has the list of points after the corrections, each with its id, title and units

### Requirement: The point request is disclosed and estimated
The note about what is sent to OpenRouter SHALL cover the step that groups the units by discussion point. The estimate of the link step on the analysis card SHALL include the point request.

#### Scenario: Estimate
- **WHEN** the link model is the default and the analysis step is open for a debate of about 29,000 characters and 42 candidate turns
- **THEN** the estimate of the link step is about US$0.07
