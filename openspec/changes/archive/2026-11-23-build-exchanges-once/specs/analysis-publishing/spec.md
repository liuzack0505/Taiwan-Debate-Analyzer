# Spec Delta

## MODIFIED Requirements

### Requirement: The published bundle holds only what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, and for each candidate unit the category, topic, target and defense type, with all manual corrections applied. It SHALL also hold the link of each unit that asks, replies or is a setup (the units that are replied to with the positions of the answered sentences), the kind of each reaction, the discussion points, each with its title and units, the sections as ranges of positions in the bundle's units, the answered value and type of non-reply of each question for each candidate with the corrections applied, and the policy summary when it exists. The public pages SHALL compute the tags, the tracks and the graphs from the links as the app does.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

#### Scenario: Link and judgment corrected
- **WHEN** the user changed the type of non-reply of a question and then publishes
- **THEN** the bundle has the new type

#### Scenario: Points corrected
- **WHEN** an analysis with points is published
- **THEN** the bundle has each point with the title and the units that the analysis saved

#### Scenario: Sections follow the units
- **WHEN** an analysis with exchanges is published and its cross-examination section starts at the unit that is the 40th unit of the bundle
- **THEN** the section in the bundle starts at position 39 of the bundle's units, and the public pages put that unit in the cross-examination

#### Scenario: Host questions
- **WHEN** an analysis is published and a media unit asks a question that both candidates reply to
- **THEN** the bundle has the link of the media unit and of each answer unit, and the public explore page draws a line from each answer to the question

#### Scenario: Replies of an attack
- **WHEN** a unit of the attacked candidate replies to an attack and the analysis is published
- **THEN** the public attack panel shows that unit as a reply, and the bundle has no `roles` and no parent on the unit labels

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary

### Requirement: The published bundle holds nothing private
The bundle SHALL NOT hold the reference transcript, source address, video description, confidence numbers, model probabilities, model names or model costs, and SHALL NOT hold defense links, an evidence flag or a promise flag.

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No model data
- **WHEN** an analysis is published
- **THEN** the bundle has no confidence numbers, model names, model costs, defense links, evidence flags or promise flags
