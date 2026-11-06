# Spec Delta

## MODIFIED Requirements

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
