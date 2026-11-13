# reply-chains Specification

## Purpose
Follows which unit answers which over the whole debate, so that a question, its answers and the follow-ups can be read as one connected exchange, also over several sections.

## Requirements

### Requirement: A candidate unit can reply to an earlier unit
For each turn of a candidate (consecutive units of one candidate), the system SHALL send one request to the link model (`LINK_MODEL`, default Claude Haiku 5.5). The request SHALL hold the whole transcript, with the section headings and the act of each moderator and media unit (question, background or procedure), in a part that the provider can cache, and then the ids of the units of the turn. For each unit of the turn, the model lists the earlier units that it replies to, or marks it as ritual (greeting, thanks, procedure).

The system SHALL check the answer: each unit of the turn once; each parent exists, is earlier, and is said by another speaker; a moderator or media parent only when its act is question; a ritual unit has no parent. When the answer fails the check, the system SHALL ask once more with the reasons. When the second answer also fails, the system SHALL keep its valid parts. A unit SHALL keep only its first parent. A ritual unit and a unit with no valid parent SHALL have no parent. Units of the moderator and of media askers SHALL be possible parents and SHALL NOT get a parent.

Without an OpenRouter key, or in mock mode, the system SHALL make the parents with a fixed rule from the turn order and SHALL NOT send a request.

#### Scenario: Answer to one of several questions
- **WHEN** a question turn has two question units and a candidate unit answers the second
- **THEN** its parent is the second question unit

#### Scenario: All parts of an answer
- **WHEN** a candidate answers a media question in four units, and the third unit talks about the candidate's own plan instead
- **THEN** each of the four units has the media question as its parent

#### Scenario: Reply to an attack from long ago
- **WHEN** a candidate replies to an attack that a rival made in a statement several turns earlier and says 「剛剛您提到」
- **THEN** the parent is that earlier attack unit, and the link crosses the sections

#### Scenario: Comment on an answer
- **WHEN** a follow-up unit says that the last answer was wrong
- **THEN** its parent is the answer unit it comments on

#### Scenario: Greeting
- **WHEN** a candidate unit only greets the audience after the moderator invites the candidate to speak
- **THEN** it has no parent

#### Scenario: A parent that breaks a rule
- **WHEN** the model gives a unit a parent that is a procedural unit of the moderator, and gives the same answer again after the retry
- **THEN** that parent is dropped, the other parents of the turn are kept, and the unit has no parent

#### Scenario: No parent
- **WHEN** a unit answers nothing
- **THEN** it has no parent

### Requirement: Chains are trees of units made from the links
The system SHALL make chains from the links: a chain is the set of units that are connected by reply links. A unit SHALL have at most one parent and MAY have several replies, so a chain is a tree and MAY branch. A chain SHALL have an id and its units SHALL be ordered by time. A unit with no parent and no replies SHALL NOT be a chain.

#### Scenario: Question, answer, follow-up
- **WHEN** A asks, B answers and A challenges the answer
- **THEN** the three units are in one chain in that order

#### Scenario: One question, several answers
- **WHEN** a media asker asks and both candidates answer in turn
- **THEN** the chain has one root and a branch for each candidate

#### Scenario: Over sections
- **WHEN** the root of a chain is in a statement and a reply is in a cross-examination
- **THEN** both are in the same chain

#### Scenario: A lone question
- **WHEN** a question gets no reply link
- **THEN** it is not part of a chain

### Requirement: The whole chain can be read from any of its units
For any unit in a chain, the system SHALL give the whole chain, from its root to its last reply, including the parts before and after that unit.

#### Scenario: From a question
- **WHEN** the chain of a question is asked for
- **THEN** it holds the question, all the replies to it and the replies to those, in order of time

#### Scenario: From a reply
- **WHEN** the chain of a reply in the middle is asked for
- **THEN** it holds the same whole chain, including the units before it

### Requirement: A changed link is saved and the chains follow
The system SHALL accept a change of the parent of a unit, including to none. The parent SHALL be an earlier unit by another speaker. The change SHALL be saved apart from the model's value, the chains SHALL be built again from the changed links, and the model's value SHALL stay unchanged. The page that lets the user make this change is left to a later change.

#### Scenario: Change a parent
- **WHEN** a changed parent for a unit is saved
- **THEN** the chains built from the links use it and the saved model value is unchanged

#### Scenario: Back to the model's value
- **WHEN** the user chooses the parent that the model gave
- **THEN** no correction is kept

### Requirement: Older analyses show the chains as not analyzed
The system SHALL open saved analyses of units versions 1 to 3, which have no reply links, and SHALL show the chains as not analyzed. Doing the analysis step again SHALL make units and chains.

#### Scenario: Old run
- **WHEN** the user opens a run whose analysis was saved with version 3
- **THEN** the page shows the same sentences and labels as before, the exchanges say that they are not analyzed, and nothing fails

### Requirement: Each link has a kind
Each link from a unit to its parent SHALL have one kind, from rules on the rounds. In the same round, a link SHALL be 回答 (answer) when a unit outside the asker's turns links to a question or an attack in the asker's turns, or to a moderator or media question, and 追問 (follow-up) when a unit in the asker's turns links to the reply to the asker's own question. Every other link SHALL be 反駁 (rebut).

#### Scenario: Answer in a cross-examination
- **WHEN** in round 1 the answerer links to a question in the asker's first turn
- **THEN** the link is an answer

#### Scenario: Follow-up in the same round only
- **WHEN** the asker links, in turn 3 of the round, to the answer of turn 2
- **THEN** the link is a follow-up, and the same link from a later round or a closing statement is a rebuttal

#### Scenario: A rhetorical question inside an answer
- **WHEN** the answerer asks a rhetorical question in the answer and the asker links to it in turn 3
- **THEN** the question opens no reply of its own, and the link is a rebuttal unless that unit is part of the reply to the asker's question

#### Scenario: Media answer
- **WHEN** a candidate links to the media question of the round
- **THEN** the link is an answer

#### Scenario: Closing statement
- **WHEN** a candidate in the closing statement links to a claim of the rival
- **THEN** the link is a rebuttal

### Requirement: Rounds come from the turn order
In a cross-examination section, the candidate turns SHALL make rounds: a new round starts at the first candidate turn of the section, when the same candidate speaks twice in a row, and after four turns, and turns 1 and 3 of a round are the asker's. In a media question section, a new round SHALL start at each moderator or media turn that has a question. Only the questions in the asker's turns and the moderator or media questions SHALL open a reply; a question inside an answer SHALL NOT.

#### Scenario: Four turns
- **WHEN** a cross-examination section has the turns A, B, A, B, then the moderator, then B, A
- **THEN** the first round is A, B, A, B with A as the asker, the moderator's turn is in no round, and the second round starts with B as the asker

#### Scenario: A question inside an answer
- **WHEN** the answerer asks a rhetorical question inside the answer
- **THEN** that question opens no reply

### Requirement: The kinds follow the corrections
The system SHALL compute the kinds when the page or the server reads the run, from the parents, speech acts, categories and sections with the user's corrections, and SHALL NOT save them or send a request for them.

#### Scenario: Corrected parent
- **WHEN** the user changes the parent of a unit from a question of the round to a unit in another section
- **THEN** the kind of the link changes from answer to rebuttal at once

### Requirement: The reply links are disclosed and estimated
The note that tells the user what is sent to OpenRouter SHALL name the step that finds the reply links. When a link model is used, the card of the analysis step SHALL give an estimate of the link step after the Jev estimate.

#### Scenario: Disclosure
- **WHEN** the user reads the note about external processing on the home page
- **THEN** it names the step that finds who replies to whom

#### Scenario: Estimate
- **WHEN** the link model is the default Claude Haiku 5.5 and the analysis step is open for a debate of about 29,000 characters and 42 candidate turns
- **THEN** the card says 「找回應連結粗估約 …」 with a cost of about US$0.06
