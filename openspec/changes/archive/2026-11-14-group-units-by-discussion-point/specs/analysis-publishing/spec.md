# Spec Delta

## MODIFIED Requirements

### Requirement: The published bundle holds only what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, and for each unit the category, topic, target, defense type, speech act, parent and follow-up kind, with all manual corrections applied. It SHALL also hold the discussion points that have two units or more, each with its title and units, the sections as ranges of positions in the bundle's units, the moderator and media units that are questions, the answered value and type of non-reply of each question for each candidate, and the policy summary when it exists. The public attack panel SHALL take the replies of an attack from the parents.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

#### Scenario: Link and judgment corrected
- **WHEN** the user changed the parent of a unit and the type of non-reply of a question and then publishes
- **THEN** the bundle has the new parent and the new type

#### Scenario: Points corrected
- **WHEN** the user put a unit into a second discussion point and changed a title and then publishes
- **THEN** the bundle has the unit in both points and the new title

#### Scenario: Sections follow the units
- **WHEN** an analysis with reply links is published and its cross-examination section starts at the unit that is the 40th unit of the bundle
- **THEN** the section in the bundle starts at position 39 of the bundle's units, and the public pages put that unit in the cross-examination

#### Scenario: Host questions
- **WHEN** an analysis with reply links is published and the moderator has one question unit and three procedural units
- **THEN** the bundle names the question unit and not the other three, and the public explore page gives the answers to it the tag 答

#### Scenario: Replies of an attack
- **WHEN** a unit of the attacked candidate has an attack as its parent and the analysis is published
- **THEN** the public attack panel shows that unit as a reply, and the bundle has no `links`

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary
