# reply-chains Specification

## Purpose
Follows which unit answers which over the whole debate, so that a question, its answers and the follow-ups can be read as one connected exchange, also over several sections.

## Requirements

### Requirement: The whole chain can be read from any of its units
For any unit in a chain, the system SHALL give each whole chain of that unit: every unit of each discussion point that holds the unit (see `discussion-points`), in order of time, including the parts before and after that unit.

#### Scenario: From a question
- **WHEN** the chains of a question that is in one point are asked for
- **THEN** there is one chain, with the question and every other unit of its discussion point, in order of time

#### Scenario: From a reply
- **WHEN** the chains of a reply in the middle are asked for
- **THEN** each holds its whole chain, including the units before the reply

#### Scenario: Unit in two points
- **WHEN** the chains of a unit that is in two points are asked for
- **THEN** there are two chains, in time order of their first units
