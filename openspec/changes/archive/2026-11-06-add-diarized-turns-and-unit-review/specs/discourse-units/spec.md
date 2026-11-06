# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
