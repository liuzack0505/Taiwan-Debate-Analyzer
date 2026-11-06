# reply-classification Specification

## Purpose
Judges how each candidate answers each question, using Bull's typology of non-replies, and how the questioner reacts, all on units, so that question rounds and cross-examination can be compared across candidates.

## Requirements

### Requirement: Each unit has a speech act
The system SHALL ask for each candidate unit whether it is a question, an assertion or something else. Units of the moderator and of media askers are not classified; such a unit SHALL count as a question when it has a question mark or 「請問」.

#### Scenario: A rhetorical question that attacks
- **WHEN** a candidate says "你知道你在說什麼嗎？"
- **THEN** the speech act is question, and the unit can also be an attack

#### Scenario: A plain statement
- **WHEN** a unit states a fact or a plan
- **THEN** the speech act is assertion

### Requirement: Each question is judged against the reply of each candidate who answers it
For each question unit and each candidate who replies after it, the system SHALL ask whether the candidate replied (gave the information asked for), replied by implication, or did not reply (gave part or none of it). The reply SHALL be that candidate's first turn after the question, ended when the asker speaks again after someone else has spoken (a moderator or media asker: asks the next question), plus that candidate's units whose parent is the question. The asker SHALL NOT be judged.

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
For a unit whose parent is a reply to a question by the same speaker, the system SHALL ask whether it accepts the answer, challenges it, asks again, or moves on.

#### Scenario: Challenge
- **WHEN** A asks, B answers, and A says that the answer is not true
- **THEN** A's unit is a follow-up that challenges

#### Scenario: Not a follow-up
- **WHEN** a unit's parent is not a reply to the speaker's own question
- **THEN** it has no follow-up kind

### Requirement: The user can change the reply judgments
The user SHALL be able to change the speech act of a unit, the answered value and the type of non-reply of a question for a candidate, and the follow-up kind of a unit. The changes SHALL be saved apart from the model's values, the model's values SHALL stay unchanged, and a change equal to the model's value SHALL NOT be kept.

#### Scenario: Change the type
- **WHEN** the user changes the type of non-reply from ignores the question to attacks the questioner
- **THEN** the change is saved and shown, and the model's value is unchanged

#### Scenario: Not analyzed
- **WHEN** a run was made before reply judgments existed
- **THEN** the reply judgments show no value chosen

### Requirement: The reply judgments are counted per candidate and section
The results SHALL show, for each candidate and each kind of section, how many questions they replied to, replied to by implication, or did not reply to, and how often each type of non-reply occurred.

#### Scenario: Compare sections
- **WHEN** the user opens the exchanges panel
- **THEN** the counts for question rounds and for cross-examination are shown side by side for each candidate
