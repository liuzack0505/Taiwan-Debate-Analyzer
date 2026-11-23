# Spec Delta

## ADDED Requirements

### Requirement: The list column shows the replied-to units during a hover
In a window 760 px wide or wider, when the mouse pointer is on a box that replies to a unit of the point, or on a reply line, or when the keyboard focus is on a reply line, the column of the point list SHALL show the heading 「回應的是」 and the replied-to units in the place of the list. A box SHALL give each unit of the point that it replies to, in time order. A line SHALL give only the units of that line. Each unit SHALL show the speaker with the colour of the speaker, the time and the text (see "The column shows the text near the marked sentences"), and SHALL have no button. The column SHALL do this also when the replied-to box is in the window. The graph SHALL NOT move when the column changes. The column SHALL have a fixed height (the window minus the site header) with the list and with the replied-to units, so that its height does not change; the replied-to units SHALL start at the top of the column.

The list SHALL come back when the pointer leaves the box or the line, or the focus leaves the line, with no delay and no animation, and at the scroll position that it had. A box that replies to no unit of the point SHALL NOT change the column. A touch SHALL NOT change the column.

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
- **WHEN** the user touches a box on a touch screen
- **THEN** the column keeps the point list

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

## MODIFIED Requirements

### Requirement: A long unit is folded
A box whose text is longer than about three lines SHALL show three lines and a 「全文」 button that opens the whole text; the button SHALL then say 「收起」. A folded box SHALL always start at the start of its text: marked sentences SHALL NOT change the text that a folded box shows.

#### Scenario: Open a long unit
- **WHEN** the user presses 「全文」 on a box
- **THEN** the box shows the whole text and the graph makes room for it

#### Scenario: A marked sentence far down a folded box
- **WHEN** the answered sentence is the last sentence of a long folded box and the user moves the pointer on the line
- **THEN** the folded box still shows its first three lines, and the column of the point list shows the marked sentence

## REMOVED Requirements

### Requirement: A strip shows the replied-to words that are out of the window
**Reason**: The column of the point list shows the replied-to units during each hover, with more text and without a cover on the graph.
**Migration**: See "The list column shows the replied-to units during a hover".

### Requirement: The strip leads to the replied-to box
**Reason**: The strip is removed. The column cannot have a button, because the list comes back when the pointer leaves the box.
**Migration**: None. The user reads the replied-to words in the column.
