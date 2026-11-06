# Spec Delta

## Purpose

Names the three kinds of section in a debate so that each is read in the right way, and shows the results split by section.

## ADDED Requirements

### Requirement: A debate is divided into sections of three kinds
The system SHALL divide the transcript into sections, each of one kind: statement, question round or cross-examination. A section is a continuous stretch of cues. Every cue that is analyzed SHALL belong to exactly one section.

#### Scenario: Statement
- **WHEN** one candidate speaks for a long stretch with no question put to them
- **THEN** the stretch is a statement section

#### Scenario: Question round
- **WHEN** a moderator or a media asker asks a question and candidates answer
- **THEN** the stretch is a question round section

#### Scenario: Cross-examination
- **WHEN** two candidates speak in turn with no moderator turn between them
- **THEN** the stretch is a cross-examination section

### Requirement: The user classifies each turn
The speaker step SHALL list every turn (one speaker talking without a break, not skipped) with its time, its speaker and its first words, and the user SHALL choose the kind of each turn. The system SHALL NOT guess the kind from the speakers, their order or the text, and every turn SHALL start unclassified. Role labels in a reference transcript SHALL NOT be used to make sections.

#### Scenario: New run
- **WHEN** the speaker step has turn points with the moderator and two candidates
- **THEN** each turn is a row marked unclassified, and no kind is chosen for the user

### Requirement: Classified turns are saved as sections
Neighbouring turns of one kind SHALL be saved as one section with the speakers, and unclassified turns SHALL NOT be saved. The analysis SHALL read an unclassified turn as a statement.

#### Scenario: User choice
- **WHEN** the user marks two neighbouring candidate turns as cross-examination
- **THEN** one cross-examination section over both turns is saved with the speakers and the next analysis uses it

#### Scenario: Turn over two stages
- **WHEN** one candidate's turn holds the end of an opening statement and the start of a cross-examination question, and the user splits it at the sentence where the question starts
- **THEN** the turn shows as two rows that the user can classify on their own, the split is saved with the speakers and is still there after a reload even if neither row is classified, and the user can merge the rows back

#### Scenario: Unclassified turn
- **WHEN** the analysis runs with some turns unclassified
- **THEN** those turns are read as statements and nothing fails

#### Scenario: Old run
- **WHEN** the user opens a run saved before sections existed, or one whose saved sections cover the whole transcript
- **THEN** it opens with no turn classified, or with each turn showing the kind of its saved section, and nothing fails

### Requirement: Results can be split by section
The results SHALL let the user see the statistics for all sections together or for one kind of section, and the default SHALL be all sections together. The counts SHALL be counts of units in the chosen sections.

#### Scenario: One kind
- **WHEN** the user chooses cross-examination
- **THEN** the counts of each candidate use only the units in cross-examination sections

#### Scenario: Default
- **WHEN** the user opens the results
- **THEN** the counts use every section
