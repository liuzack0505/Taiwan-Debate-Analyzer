# Spec Delta

## Purpose

Cuts each turn into units that each do one thing (ask one question, make one claim or give one answer), so that classification, reply links and chains all work on the same, right-sized pieces of speech.

## ADDED Requirements

### Requirement: A unit does one thing
A unit SHALL hold one move of one speaker: one question, one claim or one answer. A unit SHALL be a run of whole cues of one turn, MAY span several sentences, and MAY be part of one sentence. Every cue that is analyzed SHALL be in exactly one unit.

#### Scenario: Several sentences, one point
- **WHEN** a candidate gives one example in four sentences
- **THEN** the four sentences are one unit

#### Scenario: Claim and two questions in one turn
- **WHEN** a turn gives a record of results and then asks two separate questions
- **THEN** the turn has three units: the claim and each question

#### Scenario: Comment, then new questions
- **WHEN** a follow-up turn first says the last answer was wrong and then asks a new question
- **THEN** the comment and the question are separate units

### Requirement: A question with facets is one unit
A question SHALL be split into several units only when it holds asks that the answerer could answer one by one and skip the others. Facets that only describe one ask SHALL stay in one unit, even when they have several question marks.

#### Scenario: Facets of one ask
- **WHEN** a media question describes one day of a citizen and asks "會不會更方便？會不會更安全？會不會更放心？"
- **THEN** it is one question unit

#### Scenario: Separate asks
- **WHEN** a media question asks for the main obstacle, then for foreign examples, then for how the city will step in
- **THEN** each ask is its own question unit

### Requirement: Units are made per turn from the sentences
For a new or restarted analysis, the system SHALL make the units of each turn in one request to the language model, starting from the sentences of the turn, with the instruction to merge sentences that are one move and to split a sentence only at a cue boundary. The system SHALL check that the result covers every cue of the turn once, in order, and SHALL retry or use the fallback when it does not.

#### Scenario: Valid result
- **WHEN** the model returns groups that cover the turn in order
- **THEN** the groups become the units of the turn

#### Scenario: Invalid result
- **WHEN** the model returns groups that skip or repeat a cue
- **THEN** the system asks again with the reason, and after the last try uses the fallback for that turn

#### Scenario: Text is never changed
- **WHEN** units are made
- **THEN** the text of each unit is the joined text of its cues, with nothing added, removed or rewritten

### Requirement: The fallback is one unit per sentence
When the units of a turn cannot be made (no key, the model fails, or the result is invalid after the last try), the system SHALL use the sentences of that turn as its units and SHALL record that the turn used the fallback. Mock mode SHALL always use the fallback.

#### Scenario: Model unavailable
- **WHEN** the language model cannot be reached for a turn
- **THEN** that turn's sentences are its units, the analysis goes on, and the run shows how many turns used the fallback

### Requirement: Short units are merged
A unit shorter than the minimum unit length SHALL be merged into the next unit of the same turn, or into the previous unit when it is the last of the turn, and a unit SHALL NOT be merged across a speaker change.

#### Scenario: Short opening
- **WHEN** a unit is only 「好，」 at the start of an answer
- **THEN** it is merged into the next unit of the turn

### Requirement: The grouping is saved and units are the same everywhere
The system SHALL save the grouping of every turn with the analysis, and the page and the server SHALL rebuild the same units, with the same ids, text and times, from the saved grouping.

#### Scenario: Reopen
- **WHEN** the user reopens a run analyzed with units
- **THEN** the list shows the same units with the same labels as before

#### Scenario: Continue
- **WHEN** the user continues a partial analysis made with units
- **THEN** the saved grouping is used and no turn is split again

### Requirement: Unit splitting is disclosed
The places that tell the user what is sent to OpenRouter SHALL say that the text of each turn is sent to make the units.

#### Scenario: Disclosure
- **WHEN** the user reads the note about external processing
- **THEN** it names the unit splitting with the policy summary and the candidate search
