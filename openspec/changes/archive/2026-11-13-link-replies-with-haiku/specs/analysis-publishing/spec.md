## MODIFIED Requirements

### Requirement: The bundle holds only what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, each unit's category, topic, target, defense type, speech act and parent (all manual corrections applied), the sections, the answered value and type of non-reply of each question for each candidate, the follow-up kinds, and the policy summary when it exists. The public attack panel SHALL take the replies of an attack from the parents. The bundle SHALL NOT hold the reference transcript, source address, video description, confidence numbers, model probabilities, model names, model costs or the host acts, and SHALL NOT hold defense links, an evidence flag or a promise flag.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

#### Scenario: Link and judgment corrected
- **WHEN** the user changed the parent of a unit and the type of non-reply of a question and then publishes
- **THEN** the bundle has the new parent and the new type

#### Scenario: Replies of an attack
- **WHEN** a unit of the attacked candidate has an attack as its parent and the analysis is published
- **THEN** the public attack panel shows that unit as a reply, and the bundle has no `links`

#### Scenario: Old analysis
- **WHEN** an analysis of versions 1 to 3 is published
- **THEN** the bundle holds its sentences as units, has no parents, sections or reply judgments, and has no evidence or promise flag

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary
