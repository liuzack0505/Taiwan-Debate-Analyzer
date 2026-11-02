# Spec Delta

## MODIFIED Requirements

### Requirement: Only a candidate's own policy sentences are summarized
For each candidate the system SHALL send only the sentences that the candidate said, whose topic is policy and whose effective category is self-promotion or defense. The effective category and the effective topic SHALL include the user's manual fixes. Attacks on others, character sentences and sentences of other speakers SHALL NOT be sent.

#### Scenario: Self-promotion about policy
- **WHEN** a sentence by candidate X is labelled policy and self-promotion
- **THEN** it is part of X's input

#### Scenario: Defense of their own record
- **WHEN** a sentence by candidate X is labelled policy and defense
- **THEN** it is part of X's input

#### Scenario: Attack on another candidate
- **WHEN** a sentence by candidate X is labelled policy and attack
- **THEN** it is not part of X's input

#### Scenario: Manual topic fix
- **WHEN** the user changes the topic of a self-promotion sentence from character to policy
- **THEN** it becomes part of the input of the next summary, and a summary made before is shown as out of date

#### Scenario: Manual fix
- **WHEN** the user changes a policy sentence's category from attack to self-promotion
- **THEN** it becomes part of the input of the next summary
