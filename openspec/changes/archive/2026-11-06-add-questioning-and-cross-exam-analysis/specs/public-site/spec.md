# Spec Delta

## MODIFIED Requirements

### Requirement: The sentences scroll like a teleprompter in step with the video
The sentence classification part SHALL show the video at full width, a bar and legend of the categories, and the units in a scrolling area. While the video plays, the current unit SHALL be enlarged and marked and kept in the middle of the area. Each unit SHALL have the color of its category and show its speaker and time, and a click on it SHALL move the video to it. For a bundle of the first format, the units are its sentences.

#### Scenario: Follow the video
- **WHEN** the video time moves into a unit
- **THEN** that unit becomes the current one and is scrolled to the middle of the area

#### Scenario: Fainter neighbors
- **WHEN** a unit is current
- **THEN** the units before and after it are shown fainter, the farther the fainter

#### Scenario: Seek
- **WHEN** the visitor clicks a unit
- **THEN** the video moves to the start of that unit and plays

#### Scenario: Colors
- **WHEN** units of the four categories are shown
- **THEN** each has the color of its category and the category name is available as text

#### Scenario: No video
- **WHEN** the analysis has no video id
- **THEN** the video and the follow behavior are not shown and the units are still listed

#### Scenario: A long unit
- **WHEN** a unit spans several sentences
- **THEN** it is one item in the area and stays current for its whole time range

### Requirement: A floating card shows the details of a sentence
When the pointer is on a unit or the unit has keyboard focus, a floating card SHALL show its category, time range, speaker and topic, and, when they apply, the target of an attack or defense, that the unit is a question, the defense type, the answered value and type of non-reply of a question for each candidate, and an action that plays the video from that unit. The card SHALL NOT hide the current unit.

#### Scenario: Attack sentence
- **WHEN** the pointer is on an attack unit
- **THEN** the card shows the category, time, speaker, topic and the target of the attack

#### Scenario: Defense sentence
- **WHEN** the pointer is on a defense unit
- **THEN** the card also shows the defense type

#### Scenario: Question
- **WHEN** the pointer is on a question unit that both candidates replied to
- **THEN** the card says that it is a question and shows for each candidate whether it was answered and the type of non-reply

#### Scenario: Old bundle
- **WHEN** the pointer is on a unit of a bundle of the first format
- **THEN** the card shows no speech act and no reply judgment, and nothing fails

#### Scenario: Keyboard
- **WHEN** a unit gets keyboard focus
- **THEN** the same card is shown

## ADDED Requirements

### Requirement: Hovering a unit of a chain shows the whole chain
When the pointer is on a unit that belongs to a chain, or the unit has keyboard focus, or the unit is tapped on a touch screen, the page SHALL show the whole chain of that unit, from its first unit to its last, in order of time. The chain SHALL be shown in the same way for a question, an answer and a follow-up. A unit that is in no chain SHALL NOT show a chain.

#### Scenario: Hover a question
- **WHEN** the pointer is on a question that a media asker asked and both candidates answered
- **THEN** the whole chain is shown: the question, the answers of both candidates and any follow-ups, in order of time

#### Scenario: Hover an answer in the middle
- **WHEN** the pointer is on an answer unit in the middle of a chain
- **THEN** the same whole chain is shown, including the question before it

#### Scenario: Over sections
- **WHEN** the question is in a statement and the answer is in a cross-examination far later in the video
- **THEN** both are in the chain shown, with their times

#### Scenario: Touch
- **WHEN** the user taps a question on a phone
- **THEN** the same chain is shown, and a tap elsewhere closes it

#### Scenario: Keyboard
- **WHEN** a unit of a chain gets keyboard focus
- **THEN** the same chain is shown

#### Scenario: A question with no replies
- **WHEN** the pointer is on a question that nobody replied to
- **THEN** the card says that it is a question and shows no chain

#### Scenario: Old bundle
- **WHEN** the pointer is on a unit of a bundle of the first format
- **THEN** no chain is shown and nothing fails

### Requirement: Each step of a shown chain gives the facts and a way to play the video
Each step of a chain shown on the analysis page SHALL show the speaker, the time and the text of the unit, the reply judgments of a question unit, and the follow-up kind of a follow-up unit. Each step SHALL have an action that plays the video on the page from it.

#### Scenario: Question not answered
- **WHEN** a step is a question that a candidate did not reply to
- **THEN** it shows that candidate's type of non-reply

#### Scenario: Play from a step
- **WHEN** the user presses the time of a step in the chain
- **THEN** the video on the page plays from that time

### Requirement: The analysis page shows the exchanges
When the bundle has chains, the analysis page SHALL show the exchanges, read-only, in the same form as the local results, and each unit SHALL play the video on the page from its time. When the bundle has no chains the page SHALL NOT show an empty panel.

#### Scenario: Bundle with exchanges
- **WHEN** the user opens an analysis whose bundle has chains
- **THEN** the exchanges are shown with no controls to change them

#### Scenario: Bundle without exchanges
- **WHEN** the user opens an analysis of the first bundle format
- **THEN** no exchanges panel is shown
