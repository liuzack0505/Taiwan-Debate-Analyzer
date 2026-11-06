# reply-chains Specification

## Purpose
Follows which unit answers which over the whole debate, so that a question, its answers and the follow-ups can be read as one connected exchange, also over several sections.

## Requirements

### Requirement: A candidate unit can reply to an earlier unit
For each candidate unit, the system SHALL ask which earlier unit by another speaker it replies to, or none. The choices SHALL be the recent units by other speakers and the recent questions and attacks by other speakers. A reply with a low confidence SHALL count as none. Units of the moderator and of media askers SHALL be possible parents and SHALL NOT be asked for a parent.

#### Scenario: Answer to one of several questions
- **WHEN** a question turn has two question units and a candidate unit answers the second
- **THEN** its parent is the second question unit

#### Scenario: Reply to an attack from long ago
- **WHEN** a candidate defends against an attack that a rival made in a statement several turns earlier
- **THEN** the parent is that earlier attack unit, and the link crosses the sections

#### Scenario: Comment on an answer
- **WHEN** a follow-up unit says that the last answer was wrong
- **THEN** its parent is the answer unit it comments on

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

### Requirement: Defense links stay
The system SHALL keep the link from a defense unit to the attack unit that it answers, next to the reply links, and the attack matrix SHALL work as before.

#### Scenario: Both links
- **WHEN** a defense unit answers an attack unit
- **THEN** the defense link and the reply link are both saved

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
