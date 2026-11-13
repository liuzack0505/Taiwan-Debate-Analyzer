# debate-sections Specification

## Purpose
Names the three kinds of section in a debate so that each is read in the right way, and shows the results split by section.

## Requirements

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

### Requirement: Results can be split by section
The results SHALL let the user see the statistics for all sections together or for one kind of section, and the default SHALL be all sections together. The counts SHALL be counts of units in the chosen sections.

#### Scenario: One kind
- **WHEN** the user chooses cross-examination
- **THEN** the counts of each candidate use only the units in cross-examination sections

#### Scenario: Default
- **WHEN** the user opens the results
- **THEN** the counts use every section

### Requirement: Turn kinds are saved as sections
Neighbouring turns of one kind SHALL be saved as one section with the speakers, and unclassified turns SHALL NOT be saved. The analysis SHALL read an unclassified turn as a statement.

#### Scenario: User choice
- **WHEN** the user marks two neighbouring candidate turns as cross-examination
- **THEN** one cross-examination section over both turns is saved with the speakers and the next analysis uses it

#### Scenario: Unclassified turn
- **WHEN** the analysis runs with some turns unclassified
- **THEN** those turns are read as statements and nothing fails

### Requirement: A kind change keeps the analysis
Changing the kind of a turn SHALL NOT discard the units or the labels of the analysis and SHALL NOT ask for a confirmation. The statistics by section and the link kinds SHALL use the current sections at once.

#### Scenario: A kind changed after the analysis
- **WHEN** the user changes a turn from statement to cross-examination after the analysis is done
- **THEN** no confirmation is shown, the analysis step stays done, and the statistics of the cross-examination sections include that turn

### Requirement: Reply results made with other sections are marked as out of date
When the current sections differ from the sections that the reply passes of the analysis used, the page SHALL keep showing the old reply results, SHALL tell the user on the analysis step and on the results that the links, the answer judgments and the follow-ups were made with the old sections, and SHALL offer to do only the reply passes again.

#### Scenario: Notice
- **WHEN** a kind changed after the analysis
- **THEN** the analysis step and the results show the out-of-date notice with 「只重做回應分析」

#### Scenario: The kind changed back
- **WHEN** the user changes the kind back to the kind that the reply passes used
- **THEN** the notice goes away

#### Scenario: Redone
- **WHEN** the user does the reply passes again with the new sections
- **THEN** the notice goes away

### Requirement: Section kinds are shown with greys and a pattern
The section band of the speaker step SHALL show the kind of each turn with greys and a pattern, not with hues, so that a kind cannot be mistaken for a candidate colour or the accent colour: 申論 a light grey, 提問 the light grey with diagonal lines, 交叉詰問 a dark grey, and an unclassified turn an outline only. The dark grey SHALL have a contrast of at least 3:1 with the card and with the light grey, in light and dark mode.

#### Scenario: Not a candidate colour
- **WHEN** the colours of the section marks are checked
- **THEN** each one is grey, in light and dark mode, and every candidate colour has a hue

### Requirement: The section band has a legend
The section band SHALL have a legend that shows each mark with its name: 申論, 提問, 交叉詰問, 未分類. The legend SHALL use the same marks as the band.

#### Scenario: Legend
- **WHEN** the user opens the speaker step
- **THEN** the band has a legend with the four marks and their names
