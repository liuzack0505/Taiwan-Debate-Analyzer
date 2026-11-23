# discussion-points Specification

## Purpose
Groups the units of a debate by discussion point, so that each connection the user reads holds one thing that the speakers exchanged on, and lets the user correct the groups.

## Requirements

### Requirement: The analysis finds the discussion points of the debate
After the exchange pass, the analysis SHALL send one request to the exchange model with all the tracks (see `exchanges`), also the tracks of one unit: for each track, each unit with its id, speaker and text and the units that it replies to. The answer SHALL divide the units into discussion points: each point has a title and a list of units. A point SHALL be one matter that is argued (a concrete question, accusation or policy) with what the sides say about it, so that a reader knows who raised it, how the other side replied, and how they went on. A track that talks about several matters SHALL be divided into several points, and tracks on one matter, from any section, SHALL be in one point. A unit SHALL be in one point when it talks about one matter and in two when it talks about two. Each unit of a track SHALL be in a point, and a unit that is in no track SHALL be in no point. The prompt SHALL state these principles in general terms and SHALL NOT hold an example from one debate.

#### Scenario: Same thing far apart
- **WHEN** a candidate attacks the school lunch record in a statement, the rival answers it, and a media asker later asks both about school lunch
- **THEN** the units of both tracks are in one point with a title that names school lunch

#### Scenario: One unit about two things
- **WHEN** a candidate answers the part about school lunch and the part about the airport move of one media question in one unit
- **THEN** that unit is in both points

#### Scenario: The talk moves on
- **WHEN** a unit replies to the question about the airport move but speaks only about a new debate date
- **THEN** the unit is in a point about the debate date, together with the question that it replies to, and it is not in the point of the airport move unless the model also puts it there

#### Scenario: A question nobody answers, on a matter of another point
- **WHEN** a candidate asks about the airport move in a closing statement, nobody replies, and another point is about the airport move
- **THEN** the question is in that point, as a box with no line

#### Scenario: A question nobody answers, on a new matter
- **WHEN** a candidate asks a question that nobody replies to, and no other point is about that matter
- **THEN** the question is a point of its own

#### Scenario: Only one speaker
- **WHEN** only one candidate talks about a plan, asks nothing, and nobody replies
- **THEN** those units are in no point

### Requirement: One point holds one concrete thing
A point SHALL be about one concrete thing and SHALL NOT be a broad theme that the whole debate is about. Two different things under one theme SHALL be two points. The points SHALL be divided by the matter that is argued and SHALL NOT be divided by the phase of the debate: there SHALL be no point for the closing statements or the opening. A unit that only gives the floor, tells the time or thanks SHALL go to the point of the words around it and SHALL NOT start a point.

#### Scenario: Two things under one theme
- **WHEN** the candidates argue about the consent threshold of urban renewal and, later, about the disclosure of unsafe buildings
- **THEN** there are two points

#### Scenario: Media turn with sub-questions
- **WHEN** a media asker asks in one unit about commuting, child care, the care of elders and weekends, and each candidate answers each part in its own units
- **THEN** the answer units are divided by part into points, and the question unit is in each of those points

#### Scenario: A closing statement
- **WHEN** a candidate comes back, in the closing statement, to the school lunch record and to the airport move
- **THEN** the units go to the points of those two matters, and there is no point named after the closing statement

### Requirement: The points are checked
The system SHALL check the answer of the model. A point SHALL have a title and one unit or more, and each unit SHALL be a unit that was sent. A unit that is listed twice in one point SHALL count once; a unit in two points SHALL stay in both. Each unit that was sent SHALL be in a point. When the answer fails the check, the system SHALL ask once more with the reasons, and SHALL then use the answer that leaves the fewest units out. After the check:
- A unit that is in no point SHALL go to the point of a unit that it replies to, or of a unit that replies to it. When there is none, the units of one track that are left SHALL be a point of their own, with the first words of the first unit as the title.
- A point SHALL also get the units that its units reply to directly, when no unit further up the links is in the point, so that no box is without the words that it answers.
- A point whose units are all in another point SHALL be dropped.
- A title SHALL be cut at 20 characters; when the cut is inside an open bracket, the title SHALL end before that bracket.
- The points SHALL be in the time order of their first unit, with the ids `p1`, `p2`, …

When no answer gives a usable point, the analysis SHALL fail with the reason, and a continued analysis SHALL send the request again.

#### Scenario: Unknown unit
- **WHEN** the model lists a unit id that was not sent, and gives the same answer after the retry
- **THEN** that id is dropped and the other units of the point are kept

#### Scenario: Unit in two points
- **WHEN** the model lists one reply in two points
- **THEN** both points keep the unit

#### Scenario: Unit left out
- **WHEN** the model leaves one answer unit out of every point, and the question that it replies to is in point 4
- **THEN** the unit is in point 4

#### Scenario: Reply without its question
- **WHEN** the model puts an answer in a point and not the question that it answers, and no unit further up is in the point
- **THEN** the question is added to the point

#### Scenario: Point that became too small
- **WHEN** every unit id of a point is unknown
- **THEN** the point is dropped

#### Scenario: Procedural unit
- **WHEN** a moderator unit that only gives the floor is in no track
- **THEN** it is not sent and is in no point

#### Scenario: A point inside another point
- **WHEN** after the check each unit of one point is also in a larger point
- **THEN** the smaller point is dropped

#### Scenario: A title cut inside a bracket
- **WHEN** the model gives a title of 26 characters with 「（」 at character 15 and 「）」 at character 26
- **THEN** the title ends before 「（」

### Requirement: The points have ids and are saved
The system SHALL save the points in the analysis, in order of the time of their first unit, each with an id, its title and its units. The pass SHALL be complete when the list is saved, also when it is empty.

#### Scenario: Saved
- **WHEN** the analysis is done
- **THEN** the saved analysis has the list of points

#### Scenario: No point
- **WHEN** the model finds no point
- **THEN** an empty list is saved and the pass is not sent again on continue

### Requirement: Points without the link model
Without an OpenRouter key, or in mock mode, the system SHALL make one point for each track, with the first words of its first unit as the title, and SHALL NOT send a request.

#### Scenario: Sample in mock mode
- **WHEN** the sample is analyzed in mock mode
- **THEN** it has points and no request is sent

### Requirement: A connection is one discussion point
A chain SHALL be the units of one discussion point in order of time, with the title of the point, the lines between its units and the layer of each unit. A unit that is in several points SHALL be in the chain of each. The lines SHALL be the saved replies whose two ends are in the point, each with the sentences that are replied to, and the setups whose two ends are in the point. A unit whose replied-to units are all outside the point SHALL be connected to the nearest units further up the links that are in the point. A chain SHALL also list the replies that go to a unit of another point.

#### Scenario: Reply inside the point
- **WHEN** a point holds a question, two answer units, and a unit of the asker that replies to the first answer unit
- **THEN** both answer units have a line from the question, and the unit of the asker has a line from the first answer unit

#### Scenario: An answer to a reaction
- **WHEN** the answerer replies to the reaction of the asker
- **THEN** that unit has a line from the reaction

#### Scenario: Parent in another point
- **WHEN** a unit of a point replies to a unit that is not in the point, and the question two links above is in the point
- **THEN** the unit is connected to that question, and the chain lists the reply to the other point

#### Scenario: Two tracks in one point
- **WHEN** a point holds an attack with its reply and a later media question with its answers
- **THEN** the attack and the media question are both at the top of their own group of lines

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

### Requirement: The downloads give the points of each unit
The downloaded CSV and JSON SHALL give, for each unit, the titles of its points, and nothing when the unit is in no point.

#### Scenario: CSV
- **WHEN** the user downloads the CSV of an analysis with points
- **THEN** each row has a `points` column with the titles joined with 「；」, or an empty value

#### Scenario: JSON
- **WHEN** the user downloads the JSON of an analysis with points
- **THEN** it has the list of points, each with its id, title and units

### Requirement: The point request is disclosed and estimated
The note about what is sent to OpenRouter SHALL cover the step that makes the discussion points. The estimate of the exchange step on the analysis card SHALL include the point request.

#### Scenario: Estimate
- **WHEN** the exchange model is the default and the analysis step is open for a debate of about 29,000 characters and 89 turns
- **THEN** the estimate of the exchange step is about US$0.13

### Requirement: A point is drawn as a graph
The selected point SHALL be drawn as a graph. One box SHALL be one unit, with the speaker, the time, and the text. A box SHALL NOT show a role tag (問, 攻擊, 鋪陳, 回應, 反應), a reaction kind or an answer verdict. The time SHALL open the video at that unit as the unit list does.

#### Scenario: A box
- **WHEN** a point holds a unit of a candidate that challenges an answer
- **THEN** its box shows the name of the candidate, the time and the text, and no tag

### Requirement: A line of the graph is one reply
One line SHALL be one reply, from the unit that is replied to (above) to the unit that replies (below), and a dashed line SHALL go from a setup to the unit that it prepares. A unit that is replied to by several units SHALL have several lines below it, and a unit that replies to several units SHALL have several lines above it.

#### Scenario: Two answers to two questions of one unit
- **WHEN** a unit asks two questions, one unit of the rival answers the first and another unit answers the second
- **THEN** the question box has two lines down, one to each answer box

#### Scenario: One reply to two units
- **WHEN** a unit replies to a question of the media and to an earlier claim of the rival, and both are in the point
- **THEN** the box of that unit has two lines up

#### Scenario: The replied-to unit is not in the point
- **WHEN** a unit of the point replies to a unit that is not in the point, and a unit further up the links is in the point
- **THEN** a dotted line goes from that unit further up to the unit, so that the graph is not broken

### Requirement: The units of one turn are one stack
The units of one turn that reply to the same stack of units (or to nothing) SHALL be drawn as one stack, from top to bottom in time order, and one line SHALL go from one stack to another stack, also when it stands for several replies.

#### Scenario: An answer in three units
- **WHEN** a candidate answers in one turn three questions that the rival asked in one turn, with one unit for each question
- **THEN** the three answer units are one stack under the stack of the three questions, with one line between the stacks

### Requirement: A line shows which sentences are answered
When the pointer is on a line, or the keyboard focus is on it, the sentences that are replied to SHALL be marked in the box above, the two ends of the line SHALL stay clear, and the other boxes SHALL fade. When the pointer is on a box, the lines from that box up SHALL be marked in the same way. A line SHALL NOT show a tag.

#### Scenario: Hover on a line
- **WHEN** a unit holds three questions, a reply answers the second, and the user moves the pointer on the line of that reply
- **THEN** the second question is marked in the upper box, and the boxes that are not on the line fade

#### Scenario: A reply to the whole unit
- **WHEN** a reply has no saved sentence positions and the user moves the pointer on its line
- **THEN** the two boxes stay clear, the other boxes fade, and no sentence is marked

### Requirement: A long unit is folded
A box whose text is longer than about three lines SHALL show three lines and a 「全文」 button that opens the whole text; the button SHALL then say 「收起」. A folded box SHALL always start at the start of its text: marked sentences SHALL NOT change the text that a folded box shows.

#### Scenario: Open a long unit
- **WHEN** the user presses 「全文」 on a box
- **THEN** the box shows the whole text and the graph makes room for it

#### Scenario: A marked sentence far down a folded box
- **WHEN** the answered sentence is the last sentence of a long folded box and the user moves the pointer on the line
- **THEN** the folded box still shows its first three lines, and the column of the point list shows the marked sentence

### Requirement: The graph is laid out so that it can be read
The graph SHALL be laid out in layers: a stack is one layer below the stacks that it replies to, and the stacks of one layer are in time order from left to right. A line SHALL NOT go through a box: a line that passes several layers SHALL have its own lane in each layer between its ends. Two boxes SHALL NOT overlap. Groups of a point that no line connects SHALL each be laid out alone and placed one below the other in time order.

#### Scenario: A reply three layers below
- **WHEN** a unit in layer 4 replies to a unit in layer 1, and layers 2 and 3 have boxes between them
- **THEN** the line passes beside the boxes of layers 2 and 3, and not behind them

#### Scenario: Two groups in one point
- **WHEN** a point holds an attack with its replies and, later, a media question on the same matter with its answers, and no reply links the two
- **THEN** the second group is drawn below the first

### Requirement: The boxes adapt to the width of the panel
The width of a box SHALL adapt to the width of the panel (340, 300, 270 or 240 px): the graph uses the widest box with which it fits. When it does not fit with the narrowest box, the graph SHALL scroll sideways, and SHALL open with the first box in the middle.

#### Scenario: A narrow panel
- **WHEN** the graph is wider than the panel with boxes of 340 px and fits with boxes of 270 px
- **THEN** the boxes are 270 px wide and the graph needs no sideways scroll

### Requirement: The page is the only vertical scroller of the 討論點 tab
The graph SHALL NOT have a vertical scroll of its own: it SHALL have its full height, and the page SHALL scroll. The list of points SHALL stay in view below the site header while the page scrolls. When the user picks a point while the start of the point is above the window, the page SHALL scroll back to the start of the point.

#### Scenario: Wheel on a tall graph
- **WHEN** the graph of a point is 3000 px high and the user turns the wheel with the pointer on the graph
- **THEN** the page scrolls, and no inner box scrolls

#### Scenario: Pick a point from deep in a graph
- **WHEN** the user has scrolled to the last boxes of point 18 and clicks point 19 in the list
- **THEN** the list was still in view, and the page shows the title and the first boxes of point 19

### Requirement: A box links to the other point that it refers back to
When a unit of the point replies to a unit that is in another point and not in this point, the box SHALL show a button 「↖ 回頭提：」 with the title of that point and the time of that unit. The button SHALL select that point and mark and scroll to that unit. A stack SHALL show one button for each other point.

#### Scenario: A closing statement quotes an earlier answer
- **WHEN** a unit of point 12 replies to a unit that is only in point 3
- **THEN** its box shows 「↖ 回頭提：」 with the title of point 3, and a click selects point 3 with that unit marked

### Requirement: The 討論點 tab is read-only
The 討論點 tab SHALL have no control that changes saved data.

#### Scenario: Read-only structure
- **WHEN** the user reads a point
- **THEN** no box has a verdict menu, a checklist of points, a 「這不是回應」 button or a title field

### Requirement: The list column shows the replied-to units during a hover
In a window 760 px wide or wider, when the mouse pointer is on a box that replies to a unit of the point, or on a reply line, or when the keyboard focus is on a reply line, the column of the point list SHALL show the heading 「回應的是」 and the replied-to units in the place of the list. A box SHALL give each unit of the point that it replies to, in time order. A line SHALL give only the units of that line. Each unit SHALL show the speaker with the colour of the speaker, the time and the text (see "The column shows the text near the marked sentences"), and SHALL have no button. The column SHALL do this also when the replied-to box is in the window. The graph SHALL NOT move when the column changes. The column SHALL have a fixed height (the window minus the site header) with the list and with the replied-to units, so that its height does not change; the replied-to units SHALL start at the top of the column.

The list SHALL come back when the pointer leaves the box or the line, or the focus leaves the line, with no delay and no animation, and at the scroll position that it had. A box that replies to no unit of the point SHALL NOT change the column. On a touch screen, a box or a line that the user selected with a tap (see "A tap selects a box or a line on a touch screen") SHALL change the column as a hover does, until the selection ends.

#### Scenario: Hover on an answer
- **WHEN** the user moves the mouse pointer on the box of an answer to a question
- **THEN** the column shows 「回應的是」, the name of the asker, the time of the question and its text, and the point list does not show

#### Scenario: The height of the column
- **WHEN** the point list has three rows and the user moves the pointer on a box and off it
- **THEN** the column has the same height before, during and after the hover

#### Scenario: The pointer leaves
- **WHEN** the list was scrolled to point 12, the user moves the pointer on a box and then off it
- **THEN** the list shows again at once, at point 12

#### Scenario: A box that replies to two units
- **WHEN** the user moves the pointer on a box that replies to two units of the point
- **THEN** the column shows both units, the earlier one first

#### Scenario: One line of two
- **WHEN** a box replies to two units and the user moves the pointer on the line to the second unit
- **THEN** the column shows only the second unit

#### Scenario: The first box of a point
- **WHEN** the user moves the pointer on a box that replies to nothing
- **THEN** the column keeps the point list

#### Scenario: Touch
- **WHEN** in a window 760 px wide or wider the user taps the box of an answer on a touch screen
- **THEN** the column shows 「回應的是」 with the question, and keeps it after the finger lifts

### Requirement: The column shows the text near the marked sentences
For a reply with saved sentence positions, the column SHALL show the marked sentences, the sentence before the first and the sentence after the last of each marked part, and 「…」 at each place where text of the unit is not shown. The marked sentences SHALL have the same mark as in the graph. For a reply with no saved sentence positions, the column SHALL show the full text of the unit with no mark.

#### Scenario: A sentence in the middle
- **WHEN** a unit has five sentences and the reply answers the third
- **THEN** the column shows 「…」, sentences two to four with the third marked, and 「…」

#### Scenario: The first sentence
- **WHEN** the reply answers the first sentence of a unit of four sentences
- **THEN** the column shows sentences one and two, with the first marked, and then 「…」, and no 「…」 at the start

#### Scenario: Two marked parts
- **WHEN** the reply answers the first and the sixth sentence of a unit of eight sentences
- **THEN** the column shows sentences one and two, 「…」, sentences five to seven, and 「…」

#### Scenario: A reply to the whole unit
- **WHEN** a reply has no saved sentence positions
- **THEN** the column shows the full text of the replied-to unit, and no sentence is marked

### Requirement: The replied-to units share the height of the column
The replied-to units SHALL fit in the height of the column with no scroll bar. When they do not fit, the height SHALL be divided between them: a unit that needs less than an equal part SHALL keep its full height, and the other units SHALL share the remaining height. A unit that does not fit in its part SHALL be cut at its end with 「…」.

#### Scenario: Everything fits
- **WHEN** two short units are shown
- **THEN** each shows its whole text and nothing is cut

#### Scenario: One short and one long
- **WHEN** a unit of two lines and a unit longer than the column are shown
- **THEN** the short unit shows its whole text, and the long unit takes the remaining height and ends with 「…」

### Requirement: A tap selects a box or a line on a touch screen
On a touch screen (touch or pen input, at every window width), a tap on the body of a box, or on a reply line, SHALL select it. While it is selected, the graph SHALL show what it shows while the mouse pointer is on that box or line: the replied-to sentences marked and the other boxes faded. The selection SHALL stay after the finger lifts.

A tap on another box or line SHALL move the selection to it. A tap on the selected box or line, a tap on empty space of the graph, Escape and a change of point SHALL end the selection. A tap on a button of a box (the time, 「全文」, the transcript button, 「回頭提」) SHALL do the action of the button and SHALL NOT change the selection. A drag that moves the graph SHALL NOT select. The mouse SHALL NOT select with a click: it keeps the hover.

#### Scenario: Tap an answer
- **WHEN** on a touch screen the user taps the box of an answer that replies to two sentences of a question
- **THEN** the two sentences are marked in the box of the question, the other boxes are faded, and this stays after the finger lifts

#### Scenario: Tap the same box again
- **WHEN** a box is selected and the user taps it again
- **THEN** no sentence is marked and no box is faded

#### Scenario: Tap another box
- **WHEN** a box is selected and the user taps another box that replies to a unit
- **THEN** the marks are those of the second box

#### Scenario: A button of a box
- **WHEN** a box is selected and the user taps 「全文」 of another box
- **THEN** that box shows its full text and the selection does not change

#### Scenario: A mouse click
- **WHEN** the user clicks a box with the mouse and moves the pointer off it
- **THEN** no sentence is marked
