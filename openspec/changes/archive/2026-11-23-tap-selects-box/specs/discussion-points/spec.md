## MODIFIED Requirements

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

## ADDED Requirements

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
