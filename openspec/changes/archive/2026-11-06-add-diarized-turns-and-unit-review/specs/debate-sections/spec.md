# Spec Delta

## MODIFIED Requirements

### Requirement: The user classifies each turn
The speaker step SHALL list every turn (one speaker talking without a break, not skipped) with its time, its speaker and its first words, and the user SHALL be able to choose the kind of each turn. The turn model SHALL suggest the kind of each turn when it suggests the speakers; a suggestion SHALL fill only a turn that has no kind yet, and SHALL NOT replace a kind the user chose. A turn with no suggested kind SHALL start unclassified. Role labels in a reference transcript SHALL NOT be used to make sections. The list SHALL NOT offer to split a turn: a turn is the stretch between two turn points.

#### Scenario: New run
- **WHEN** the speaker step has turn points from voice changes, named by the turn model
- **THEN** each turn is a row with the kind the model suggested, and the user can change it

#### Scenario: Suggestions again
- **WHEN** the user chose cross-examination for a turn and then asks for suggestions again
- **THEN** that turn keeps cross-examination, and only turns with no kind get the model's kind

#### Scenario: No suggestions
- **WHEN** the run has no voice segments, or the model gave no kind for a turn
- **THEN** that turn is a row marked unclassified

#### Scenario: Row opens the transcript
- **WHEN** the user clicks a row of the list
- **THEN** the video goes to the start of that turn and the page scrolls to its first sentence in the transcript, which is marked for a moment

## ADDED Requirements

### Requirement: Turn kinds are saved as sections
Neighbouring turns of one kind SHALL be saved as one section with the speakers, and unclassified turns SHALL NOT be saved. The analysis SHALL read an unclassified turn as a statement.

#### Scenario: User choice
- **WHEN** the user marks two neighbouring candidate turns as cross-examination
- **THEN** one cross-examination section over both turns is saved with the speakers and the next analysis uses it

#### Scenario: Unclassified turn
- **WHEN** the analysis runs with some turns unclassified
- **THEN** those turns are read as statements and nothing fails

## REMOVED Requirements

### Requirement: Classified turns are saved as sections
**Reason**: Replaced by "Turn kinds are saved as sections". A turn can no longer be split in the list, so saved splits are gone, and old runs get no special handling.
**Migration**: None. Old runs are not supported (see the no-compatibility principle in AGENT.md).
