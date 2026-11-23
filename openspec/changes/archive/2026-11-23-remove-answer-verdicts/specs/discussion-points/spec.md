# Spec Delta

## ADDED Requirements

### Requirement: The 討論點 tab is read-only
The 討論點 tab SHALL have no control that changes saved data.

#### Scenario: Read-only structure
- **WHEN** the user reads a point
- **THEN** no box has a verdict menu, a checklist of points, a 「這不是回應」 button or a title field

## MODIFIED Requirements

### Requirement: The 討論點 tab lists the points and shows one point
The 討論點 tab of step 4 SHALL list the points in time order, each with its number, title and number of units. The selected point SHALL show its title as text, its number of units and its graph (see "A point is drawn as a graph"). The structure SHALL be read-only.

#### Scenario: Select a point
- **WHEN** the user clicks point 4 in the list
- **THEN** the title and the graph of point 4 show, and point 4 is marked in the list

#### Scenario: First open
- **WHEN** the user opens the tab of an analysis with points
- **THEN** the first point is selected

#### Scenario: No reply analysis
- **WHEN** the analysis has no points
- **THEN** the tab tells the user to do the reply passes again, with the button 「只重做交鋒分析」

#### Scenario: No track
- **WHEN** the analysis has an empty list of points
- **THEN** the tab says 「這場沒有找到交鋒（沒有人提問或攻擊對方而得到回應）。」

### Requirement: The 討論點 tab explains itself
The tab SHALL show one line that says what a point is and how to read the graph. It SHALL NOT show a legend.

#### Scenario: Hint
- **WHEN** the user opens the tab
- **THEN** the line 「每個討論點是一件被爭論的事：誰提出來、對方怎麼回、後來怎麼追問。一個方塊是一段話，一條線是一個回應；把滑鼠移到線上，被回應的那幾句會標出來。」 shows above the points

### Requirement: A point is drawn as a graph
The selected point SHALL be drawn as a graph. One box SHALL be one unit, with the speaker, the time, and the text. A box SHALL NOT show a role tag (問, 攻擊, 鋪陳, 回應, 反應), a reaction kind or an answer verdict. The time SHALL open the video at that unit as the unit list does.

#### Scenario: A box
- **WHEN** a point holds a unit of a candidate that challenges an answer
- **THEN** its box shows the name of the candidate, the time and the text, and no tag

### Requirement: A line shows which sentences are answered
When the pointer is on a line, or the keyboard focus is on it, the sentences that are replied to SHALL be marked in the box above, the two ends of the line SHALL stay clear, and the other boxes SHALL fade. When the pointer is on a box, the lines from that box up SHALL be marked in the same way. A line SHALL NOT show a tag.

#### Scenario: Hover on a line
- **WHEN** a unit holds three questions, a reply answers the second, and the user moves the pointer on the line of that reply
- **THEN** the second question is marked in the upper box, and the boxes that are not on the line fade

#### Scenario: A reply to the whole unit
- **WHEN** a reply has no saved sentence positions and the user moves the pointer on its line
- **THEN** the two boxes stay clear, the other boxes fade, and no sentence is marked

## REMOVED Requirements

### Requirement: The 討論點 tab corrects answer verdicts
**Reason**: The analysis no longer judges answers or reactions (see proposal.md).
**Migration**: None. The rule that the tab has no control that changes saved data is now in "The 討論點 tab is read-only".
