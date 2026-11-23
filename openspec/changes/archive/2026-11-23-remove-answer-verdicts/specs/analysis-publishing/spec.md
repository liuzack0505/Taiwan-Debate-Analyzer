# Spec Delta

## ADDED Requirements

### Requirement: The published bundle holds what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, and for each candidate unit the category, topic, target and defense type, with all manual corrections applied. It SHALL also hold the link of each unit that asks, replies or is a setup (the units that are replied to with the positions of the answered sentences), the discussion points, each with its title and units, the sections as ranges of positions in the bundle's units, and the policy summary when it exists. It SHALL NOT hold an answer judgment or a reaction kind. The public pages SHALL compute the tracks and the graphs from the links as the app does.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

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

#### Scenario: No judgment
- **WHEN** an analysis with links is published
- **THEN** the bundle has no `judgments` and no `reactions`

## REMOVED Requirements

### Requirement: The published bundle holds only what the public pages show
**Reason**: The requirement put the answer judgments and the reaction kinds in the bundle, and they are removed.
**Migration**: None. See "The published bundle holds what the public pages show".
