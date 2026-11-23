# reply-classification Specification

## Purpose
Judges how each candidate answers each question, using Bull's typology of non-replies, and how the questioner reacts, all on units, so that question rounds and cross-examination can be compared across candidates.

## Requirements

### Requirement: Each question is judged against the reply of each candidate who answers it
The questions to judge SHALL be the units that ask for an answer (see `exchanges`). For each question and each candidate, other than the asker, who has units that respond under it, the system SHALL ask whether the candidate replied (gave the information asked for), replied by implication, or did not reply (gave part or none of it). The reply SHALL be exactly the units of that candidate that are responses (see `exchanges`) and are below the question in the links (they reply to the question, or to a unit that is below it), in order of time, also when they are in a later turn or a later section. A question with several parts SHALL count as replied to when the reply addresses most of the parts. A question that no unit of a candidate responds to SHALL have no judgment for that candidate. A unit that does not ask SHALL NOT be judged.

#### Scenario: Reply
- **WHEN** a candidate says what they will do about the question asked
- **THEN** the question is replied to by that candidate

#### Scenario: Reply by implication
- **WHEN** a candidate does not state a position but makes it clear without saying it
- **THEN** the question is replied to by implication, and it has no type of non-reply

#### Scenario: Partial answer
- **WHEN** a candidate answers one part of a two-part question
- **THEN** the question is not replied to, and the type of non-reply is an incomplete answer

#### Scenario: Two candidates answer one question
- **WHEN** a media asker asks one question and both candidates answer in turn
- **THEN** the question has one judgment for each candidate

#### Scenario: A complete dodge
- **WHEN** a candidate talks only about his own record in the turn where he answers a question
- **THEN** his units reply to the question, the question is judged for that candidate, and it is not replied to

#### Scenario: The moderator hands over
- **WHEN** the moderator asks, the first candidate answers, the moderator says "請乙回答", and the second candidate answers
- **THEN** the units of both candidates reply to the question, the unit of the moderator replies to nothing, and both answers are judged against it

#### Scenario: One of two questions
- **WHEN** a turn has two question units and the units of the answer reply only to the first
- **THEN** the first question has a judgment and the second has none

#### Scenario: A rhetorical question in an answer
- **WHEN** the answerer asks a rhetorical question inside the answer
- **THEN** that unit replies to the question, does not ask, and is not judged

#### Scenario: A late answer
- **WHEN** a candidate dodges a question in the next turn and answers it in the next section with units that point back at the question
- **THEN** the reply holds the units of both moments, and the question is replied to

#### Scenario: A second answer after 「你沒有回答」
- **WHEN** the asker says that the answer did not answer and asks the same thing again, and the candidate replies to that unit
- **THEN** the second answer is part of the reply to the first question, and the unit of the asker is a question with its own judgment

#### Scenario: A second answer after a comment
- **WHEN** the asker only comments on the answer and does not ask, and the candidate replies to the comment
- **THEN** the unit of the candidate is a reaction and is not part of the judged reply

#### Scenario: Nobody responds
- **WHEN** a candidate asks a question in a closing statement and the other candidate does not speak again
- **THEN** the question has no judgment

#### Scenario: A question with four parts
- **WHEN** a media asker asks about four things in one unit and a candidate addresses three of them
- **THEN** the question is replied to by that candidate

#### Scenario: An accusation phrased as a question
- **WHEN** a candidate says 「這句話是誰說的？」 about an earlier line of the rival
- **THEN** the unit does not ask and has no judgment

### Requirement: A non-reply has a type from Bull's typology
For a question that a candidate did not reply to, the system SHALL ask for the main type of non-reply from Bull's typology. It SHALL apply in question rounds and in cross-examination, and in cross-examination an attack on the rival who asked SHALL count as attacking the questioner.

#### Scenario: The types
- **WHEN** a question is not replied to
- **THEN** the choices are: ignores the question; acknowledges the question without answering it; questions the question; attacks the question; attacks the questioner; declines to answer; makes a political point; gives an incomplete reply; repeats the answer to a previous question; states or implies that the question has already been answered; apologizes; and literalism

#### Scenario: Political point
- **WHEN** a candidate answers a question about a budget by attacking the rival's record
- **THEN** the type is makes a political point

#### Scenario: Attacking the rival who asked
- **WHEN** in a cross-examination a candidate answers a rival's question by attacking that rival
- **THEN** the type is attacks the questioner

#### Scenario: Replied
- **WHEN** a question is replied to, directly or by implication
- **THEN** it has no type of non-reply for that candidate

### Requirement: A follow-up unit has a kind
For each candidate unit that is a reaction (see `exchanges`), the system SHALL ask whether it accepts the response (接受), challenges it (質疑) or asks the same thing again (再問). The system SHALL give Jev the unit that the response replies to, the units that the reaction replies to, and the unit. A unit that replies to nothing SHALL have no kind.

#### Scenario: Challenge
- **WHEN** A asks, B answers, and A says that the answer is not true
- **THEN** A's unit is a reaction to the answer, and its kind is 質疑

#### Scenario: A comment on an answer to the media
- **WHEN** a candidate says that the rival's answer to a media question was empty
- **THEN** the unit is a reaction to that answer, and its kind is 質疑

#### Scenario: Not a follow-up
- **WHEN** a unit replies to a question
- **THEN** it has no reaction kind

#### Scenario: A new question
- **WHEN** the asker hears the answer and asks about another matter, with no reply to the answer
- **THEN** the unit is a question and has no kind

### Requirement: The user can change the reply judgments
The user SHALL be able to change the answered value and the type of non-reply of a question for a candidate. The changes SHALL be saved apart from the model's values, the model's values SHALL stay unchanged, and a change equal to the model's value SHALL NOT be kept. The user SHALL NOT be able to change a link or the kind of a reaction.

#### Scenario: Change the type
- **WHEN** the user changes the type of non-reply from ignores the question to attacks the questioner
- **THEN** the change is saved and shown, and the model's value is unchanged

#### Scenario: Not analyzed
- **WHEN** the model did not judge a question for a candidate
- **THEN** no judgment is shown for that question and candidate

### Requirement: The reply judgments are counted per candidate and section
The results SHALL show, for each candidate and each kind of section, how many questions they replied to, replied to by implication, or did not reply to, and how often each type of non-reply occurred.

#### Scenario: Compare sections
- **WHEN** the user opens the exchanges panel
- **THEN** the counts for question rounds and for cross-examination are shown side by side for each candidate

### Requirement: Answer verdicts have their own style
The answer verdicts SHALL NOT use the colours of the categories. Each verdict SHALL have an icon and its name: ✓ 有回答, ◐ 隱含回答, ✕ 沒有回答. A verdict chip SHALL have a neutral background. The colours SHALL be theme tokens with light and dark values, and the text and icons SHALL have enough contrast on the chip. The explore panel and the line card of the explore page SHALL use this style.

#### Scenario: Not answered is not an attack
- **WHEN** a question was not answered
- **THEN** its verdict shows ✕ 沒有回答 on a neutral chip, not in the red of the attack category

#### Scenario: Dark mode
- **WHEN** the system uses dark mode
- **THEN** the verdict chips use the dark values of the tokens

### Requirement: The exchange table shows the verdict icons
The exchange table (the results step, the public page and the explore panel) SHALL show the icon of each verdict before its name and number, and SHALL show the line 「隱含：沒有直接說，但從內容可推出答案」 below the table.

#### Scenario: Exchange table
- **WHEN** the user reads the exchange table of a candidate with 4 answered, 1 implicit and 2 not answered questions in question rounds
- **THEN** the cell shows ✓ 有回答 4・◐ 隱含回答 1・✕ 沒有回答 2, and the line below the table explains 隱含
