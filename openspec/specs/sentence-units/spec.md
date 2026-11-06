# sentence-units Specification

## Purpose
Cut the transcript into the sentence units that Jev classifies and the report shows: a fixed rule ends a unit at strong punctuation (。？！) or a speaker change, merges very short units into a neighbor of the same speaker, and each unit is one row everywhere, classified with its neighbors as context.

## Requirements

### Requirement: A unit is one row everywhere
Each unit SHALL appear as a single row, with its combined text, in the results table, the quotes, the exports and the response links. It SHALL start at the start of its first cue and end at the end of its last cue, and following a unit's time link SHALL play from the start of its first cue.

#### Scenario: Results table
- **WHEN** a unit is made of four cues
- **THEN** the table shows one row for it, with the combined text and the time of the first cue

#### Scenario: Seeking
- **WHEN** the user clicks the time of a unit
- **THEN** the video plays from where its first cue begins

#### Scenario: Export
- **WHEN** the analysis is exported
- **THEN** a unit is one record with the combined text and the start time of its first cue

### Requirement: Units are classified with context on both sides
Each unit SHALL be classified together with the up to 4 units before it and the up to 2 units after it, and the classification question SHALL say that a unit may be part of a longer remark that is to be understood from its neighbors while only the unit itself is judged.

#### Scenario: Context after
- **WHEN** a unit is sent for classification and two units follow it
- **THEN** the request includes those two following units as context

#### Scenario: End of the transcript
- **WHEN** a unit is the last one of the transcript
- **THEN** it is sent with no following context and the classification still works

### Requirement: Units end at strong punctuation
A sentence unit SHALL end after the cue whose text ends with a sentence-ending mark (。？！), or when the speaker changes. A unit SHALL NOT be cut at a comma, enumeration comma, semicolon or any other weak mark, and SHALL NOT be cut because of its length: there is no maximum length. Every cue's text appears in exactly one unit. In version 4 these sentence units are the starting sentences that the discourse units are made from, and the final units follow the discourse-units capability.

#### Scenario: Two sentences
- **WHEN** consecutive cues are 「獨裁和阿爸的經營底下，」「不僅弊病叢生，」「也是弊案不斷。」「現在綠色執政可以說是貪腐無能的暴政。」
- **THEN** the first three cues are one unit and the last cue is the next unit

#### Scenario: Comma inside a long sentence
- **WHEN** a sentence of 120 characters has commas and no sentence-ending mark until its end
- **THEN** it is one unit

#### Scenario: Speaker change
- **WHEN** the next cue belongs to a different speaker before any sentence-ending mark
- **THEN** the unit ends, whatever its length

#### Scenario: Last unit
- **WHEN** the transcript ends without a sentence-ending mark
- **THEN** the remaining cues form the last unit

#### Scenario: Starting sentences of version 4
- **WHEN** an analysis of version 4 is made
- **THEN** these sentence units are given to the unit splitting, which may merge them or split them at a cue boundary

### Requirement: Short units are merged
A unit shorter than 10 characters (not counting punctuation) SHALL be merged into the next unit of the same speaker, or into the previous unit of the same speaker when there is no next unit of that speaker before the speaker changes. A unit SHALL NOT be merged across a speaker change. The merged unit's text is the joined cue texts.

#### Scenario: Short answer before a long sentence
- **WHEN** a speaker's unit is 「對。」 and the next unit of the same speaker is 「我們來看一下去年的預算。」
- **THEN** they form one unit

#### Scenario: Short unit at the end of a turn
- **WHEN** a short unit is the last of the speaker's turn
- **THEN** it is merged into the previous unit of the same speaker

#### Scenario: Short unit alone in a turn
- **WHEN** a speaker says only a short unit between two other speakers
- **THEN** it stays a unit of its own

### Requirement: The minimum unit length is adjustable
The minimum length of a unit SHALL be a named constant, so it can be tuned in one place, and every part of the system that builds units SHALL use it.

#### Scenario: Tuning
- **WHEN** the constant is changed in one place
- **THEN** the browser and the server build units with the new value
