# Spec Delta

## MODIFIED Requirements

### Requirement: The bundle holds only what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the sentences with their times, speakers and text, each sentence's category, topic, target, defense type and evidence flag (all manual corrections applied), and promise flag, the reply links, and the policy summary when it exists. It SHALL NOT hold the reference transcript, source address, video description, confidence numbers, model probabilities or model names.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary
