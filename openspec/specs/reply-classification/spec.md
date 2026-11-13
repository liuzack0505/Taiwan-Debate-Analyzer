# reply-classification Specification

## Purpose
Judges how each candidate answers each question, using Bull's typology of non-replies, and how the questioner reacts, all on units, so that question rounds and cross-examination can be compared across candidates.

## Requirements

### Requirement: Each unit has a speech act
The system SHALL ask for each candidate unit whether it is a question, an assertion or something else. The system SHALL ask Jev, for each unit of the moderator and of media askers, with four units before it and two after it as context, whether it asks the candidates for an answer (question), runs the debate (procedural) or gives background (context). Such a unit SHALL count as a question only when its act is question. The analysis SHALL save these acts.

#### Scenario: A rhetorical question that attacks
- **WHEN** a candidate says "你知道你在說什麼嗎？"
- **THEN** the speech act is question, and the unit can also be an attack

#### Scenario: A plain statement
- **WHEN** a unit states a fact or a plan
- **THEN** the speech act is assertion

#### Scenario: A media request without a question mark
- **WHEN** a media asker says 「請兩位候選人告訴國人您的願景」
- **THEN** the act of the unit is question

#### Scenario: An invitation to speak
- **WHEN** the moderator says 「請沈伯洋候選人發言？」
- **THEN** the act of the unit is procedural, and it is not a question

### Requirement: Each question is judged against the reply of each candidate who answers it
The questions to judge SHALL be the questions in the asker's turns of a cross-examination round, the moderator and media questions, and the questions in statements that a unit of another speaker has as its parent. A question inside an answer SHALL NOT be judged. For each question and each candidate who replies after it, the system SHALL ask whether the candidate replied (gave the information asked for), replied by implication, or did not reply (gave part or none of it). The reply SHALL be that candidate's first turn after the question, ended when the asker speaks again after someone else has spoken (a moderator or media asker: asks the next question), plus that candidate's units whose parent is the question. The asker SHALL NOT be judged.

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
- **WHEN** a candidate's next turn after a question has no unit that replies to it
- **THEN** the question is still judged for that candidate, and it is not replied to

#### Scenario: The moderator hands over
- **WHEN** the moderator asks, the first candidate answers, the moderator says "請乙回答", and the second candidate answers
- **THEN** both answers are judged against the question

#### Scenario: One of two questions
- **WHEN** a turn has two question units and the answer covers only the first
- **THEN** the first question is replied to and the second is not

#### Scenario: A rhetorical question in an answer
- **WHEN** the answerer of a cross-examination round asks a rhetorical question in the answer
- **THEN** that question is not judged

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
For a unit whose link has the kind follow-up, the system SHALL ask whether it accepts the answer, challenges it, asks again, or moves on.

#### Scenario: Challenge
- **WHEN** A asks, B answers, and A says in the same round that the answer is not true
- **THEN** A's unit is a follow-up that challenges

#### Scenario: Not a follow-up
- **WHEN** a unit's link is an answer or a rebuttal, for example a link from a closing statement to an answer in a cross-examination
- **THEN** it has no follow-up kind

### Requirement: The user can change the reply judgments
The user SHALL be able to change the speech act of a unit, the answered value and the type of non-reply of a question for a candidate, and the follow-up kind of a unit. The changes SHALL be saved apart from the model's values, the model's values SHALL stay unchanged, and a change equal to the model's value SHALL NOT be kept.

#### Scenario: Change the type
- **WHEN** the user changes the type of non-reply from ignores the question to attacks the questioner
- **THEN** the change is saved and shown, and the model's value is unchanged

#### Scenario: Not analyzed
- **WHEN** the model did not judge a question for a candidate
- **THEN** no judgment is shown for that question and candidate until the user saves one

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
