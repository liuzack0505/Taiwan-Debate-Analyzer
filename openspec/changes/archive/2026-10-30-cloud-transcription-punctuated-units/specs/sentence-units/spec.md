## ADDED Requirements

### Requirement: Units end at strong punctuation
A sentence unit SHALL end after the cue whose text ends with a sentence-ending mark (。？！), or when the speaker changes. A unit SHALL NOT be cut at a comma, enumeration comma, semicolon or any other weak mark, and SHALL NOT be cut because of its length: there is no maximum length. Every cue's text appears in exactly one unit.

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

## REMOVED Requirements

### Requirement: Sentence ends are found by Jev
**Reason**: Units are cut at the punctuation of the transcript, which comes from the reference transcript or the cloud transcript.
**Migration**: See "Units end at strong punctuation". Analyses saved with Jev's sentence ends keep their saved probabilities (see `analysis-runs`).

### Requirement: Units are cut by a fixed rule
**Reason**: The probability threshold and the 40 and 70 character limits are replaced by punctuation.
**Migration**: See "Units end at strong punctuation" and "Short units are merged".

### Requirement: Jev predicts the punctuation after each cue
**Reason**: Punctuation is now part of the transcript text, so it no longer has to be predicted.
**Migration**: Analyses saved earlier keep their predicted marks for display.

### Requirement: Punctuation marks are display only
**Reason**: Punctuation is part of the cue text and of the unit text.
**Migration**: None.

### Requirement: The cut limits are adjustable
**Reason**: There is no probability threshold or maximum length any more.
**Migration**: See "The minimum unit length is adjustable".

### Requirement: Without Jev the old builder is used
**Reason**: Units no longer depend on Jev, so mock mode builds the same units.
**Migration**: None.
