# discourse-units Specification

## Purpose
Cuts each turn into units that each do one thing (ask one question, make one claim or give one answer), so that classification, reply links and chains all work on the same, right-sized pieces of speech.

## Requirements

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
The system SHALL make the units of each turn in one request to the language model, starting from the sentences of the turn, with the instruction to merge sentences that are one move and to split a sentence only at a cue boundary. It SHALL do this in the unit step, for each turn that has no units. The system SHALL check that the result covers every cue of the turn once, in order, and SHALL retry or use the fallback when it does not.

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
The system SHALL save the units of every turn as the result of the unit step, and SHALL save the grouping that an analysis used with that analysis. The page and the server SHALL rebuild the same units, with the same ids, text and times, from the saved grouping.

#### Scenario: Reopen
- **WHEN** the user reopens a run analyzed with units
- **THEN** the list shows the same units with the same labels as before

#### Scenario: Continue
- **WHEN** the user continues a partial analysis made with units
- **THEN** the saved grouping is used and no turn is split again

#### Scenario: Same units in both steps
- **WHEN** the user compares the unit step and the unit list of the analysis
- **THEN** both show the same units

### Requirement: Unit splitting is disclosed
The places that tell the user what is sent to OpenRouter SHALL say that the text of each turn is sent to make the units.

#### Scenario: Disclosure
- **WHEN** the user reads the note about external processing
- **THEN** it names the unit splitting with the policy summary and the candidate search

### Requirement: Units are split in their own step
Splitting the turns into units SHALL be a step of its own, after speaker segmentation and before sentence classification. The user SHALL start it. It SHALL show the progress while it runs, SHALL be able to be cancelled, and SHALL keep the units that were finished before a cancel or a failure.

#### Scenario: Start the step
- **WHEN** the speakers are set and the user starts the unit step
- **THEN** every turn is split, the progress is shown, and the step is done when every turn has units

#### Scenario: Cancel
- **WHEN** the user cancels the step halfway
- **THEN** the turns already split keep their units, and starting the step again splits only the others

#### Scenario: No key or mock mode
- **WHEN** the step runs without an OpenRouter key or in mock mode
- **THEN** every turn uses the fallback and the step is done

### Requirement: The unit step shows the units and they cannot be edited
The unit step SHALL show the transcript with the start of each unit marked, and how many units there are, how many turns have no units and how many used the fallback. The user SHALL NOT be able to merge, split or move units by hand.

#### Scenario: Unit starts in the transcript
- **WHEN** the user opens the unit step of a run whose turns are split
- **THEN** the transcript marks the first sentence of each unit, and the step shows the number of units

#### Scenario: No hand editing
- **WHEN** the user looks at a unit in the unit step
- **THEN** there is no control to merge, split or move it

### Requirement: Only changed turns lose their units
When the speaker assignment changes after the turns were split, the turns whose speaker, first cue or last cue changed SHALL lose their units and all other turns SHALL keep theirs. The unit step SHALL then be not done until the turns without units are split, and starting it SHALL split only those turns.

#### Scenario: One turn point moved
- **WHEN** the user moves one turn point, which changes two turns
- **THEN** only those two turns have no units, the unit step is not done, and starting it again sends only those two turns

#### Scenario: Save with no change
- **WHEN** the speaker assignment is saved again with the same turns
- **THEN** every turn keeps its units and the unit step stays done

### Requirement: The analysis needs every turn split
Sentence classification SHALL start only when the unit step is done, and SHALL use the saved units without sending any split request.

#### Scenario: Unit step not done
- **WHEN** the user tries to start the analysis while some turns have no units
- **THEN** the analysis does not start and the page points the user to the unit step

#### Scenario: Unit step done
- **WHEN** the unit step is done and the user starts the analysis
- **THEN** the analysis uses those units and sends no split request

### Requirement: The unit step folds each turn
The unit step SHALL show each turn folded at first: its header and the first line of its first unit. A button in the header of the turn SHALL open it and show every unit. Its name SHALL say how many units the turn has (「展開 N 個單位」, or 「展開全文」 for one unit), and 「收起」 SHALL fold the turn again. A turn with only one short unit SHALL have no button. Folding SHALL NOT change any unit and SHALL NOT send a request.

#### Scenario: Open the step
- **WHEN** the user opens the unit step of a run with 92 split turns
- **THEN** each turn shows its first unit on one line, and the page is much shorter than with every unit shown

#### Scenario: Open one turn
- **WHEN** the user presses 「展開 3 個單位」 on a turn
- **THEN** the three units of that turn are shown, the button says 「收起」, and the other turns stay folded

### Requirement: All turns can be opened or folded at once
The button 「全部展開」 above the list SHALL open every turn that can be folded, and then its name SHALL be 「全部收起」, which folds every turn. The fold buttons SHALL work with the keyboard and SHALL say whether their turn is open (`aria-expanded`).

#### Scenario: Open all
- **WHEN** the user presses 「全部展開」
- **THEN** every turn shows all its units and the button says 「全部收起」

#### Scenario: Keyboard
- **WHEN** the user moves the focus to the fold button of a turn and presses Enter
- **THEN** the turn opens and the button has `aria-expanded="true"`
