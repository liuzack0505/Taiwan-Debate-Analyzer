## ADDED Requirements

### Requirement: The published bundle holds only what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, and for each unit the category, topic, target, defense type, speech act, parent and follow-up kind, with all manual corrections applied. It SHALL also hold the sections, the answered value and type of non-reply of each question for each candidate, and the policy summary when it exists. The public attack panel SHALL take the replies of an attack from the parents.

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

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary

### Requirement: The published bundle holds nothing private
The bundle SHALL NOT hold the reference transcript, source address, video description, confidence numbers, model probabilities, model names, model costs or the host acts, and SHALL NOT hold defense links, an evidence flag or a promise flag.

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No model data
- **WHEN** an analysis is published
- **THEN** the bundle has no confidence numbers, model names, model costs, host acts, defense links, evidence flags or promise flags

## REMOVED Requirements

### Requirement: The bundle holds only what the public pages show
**Reason**: Replaced by "The published bundle holds only what the public pages show" and "The published bundle holds nothing private", the same rules without the scenario "Old analysis", which promised a bundle for analyses of units versions 1 to 3. AGENT.md: no compatibility code for old runs. (OpenSpec does not let a MODIFIED requirement drop a scenario, so the requirement is replaced.)
**Migration**: Nothing changes for new runs. For an old run, make a new run.
