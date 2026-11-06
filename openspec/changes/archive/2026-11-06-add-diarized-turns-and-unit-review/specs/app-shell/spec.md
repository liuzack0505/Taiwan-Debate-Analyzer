# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: A banner lists the four steps with a state circle`
- TO: `### Requirement: A banner lists the five steps with a state circle`

## MODIFIED Requirements

### Requirement: A banner lists the five steps with a state circle
Every analysis page, including the new analysis page, SHALL show a banner with five steps in this order: video source, speaker segmentation, unit splitting, sentence classification and policy summary. A circle in front of each step SHALL show its state: a check mark when done, a filled circle with the step number for the open step, and a grey circle with the number otherwise. The banner SHALL NOT show a text for the state.

#### Scenario: Run with the summary pending
- **WHEN** the user opens a run whose analysis is done and whose summary is not done
- **THEN** steps 1 to 4 show a check mark and step 5 shows its number

#### Scenario: Open step
- **WHEN** the user opens the unit splitting step
- **THEN** its circle is filled with the number 3 and the other steps keep their own states

#### Scenario: No state text
- **WHEN** any banner is shown
- **THEN** no step shows words such as "in progress" or "not started"

### Requirement: A tile shows the key facts of a run and opens it
Each tile SHALL show the video thumbnail, the title, the candidate names, one progress mark for each of the five steps, and the creation time. A click on a tile SHALL open `/runs/<id>`. A run that cannot be read SHALL show a tile that says so and does not open. A tile SHALL show a neutral picture when the run has no video or the thumbnail does not load.

#### Scenario: Open from a tile
- **WHEN** the user clicks the tile of a run
- **THEN** the address becomes `/runs/<id>` and that run opens

#### Scenario: Unreadable run
- **WHEN** a run folder cannot be read
- **THEN** its tile says that the record cannot be read and a click does nothing

#### Scenario: No thumbnail
- **WHEN** the run is the built-in sample or the thumbnail fails to load
- **THEN** the tile shows a neutral picture and all other facts

### Requirement: Banner states come from the recorded steps
Each of the five steps SHALL take its state from the recorded step of the same name. A step that is running SHALL show its circle with a progress mark, and a failed step SHALL show a mark that says it failed.

#### Scenario: Analysis done
- **WHEN** the recorded analysis step is done
- **THEN** sentence classification shows a check mark

#### Scenario: Running step
- **WHEN** the summary step of the open run is running
- **THEN** the policy summary circle shows a progress mark and changes when the step ends, without a page reload

#### Scenario: Failed step
- **WHEN** the analysis step failed
- **THEN** the sentence classification circle shows a failed mark

#### Scenario: Unit step running
- **WHEN** the unit step of the open run is running
- **THEN** the unit splitting circle shows a progress mark and changes when the step ends, without a page reload

### Requirement: Each step has its own view
The page SHALL show the view of one step at a time. A click on a step in the banner SHALL show that step's view without leaving the run. The sentence classification view SHALL NOT contain the policy summary: the policy summary has its own view. The open step SHALL be kept in the address as `?step=source|speakers|units|analysis|summary` so that a reload shows the same step; the older value `results` SHALL open the sentence classification view.

#### Scenario: Default step
- **WHEN** the user opens `/runs/<id>` with no `step` and a step is not done
- **THEN** the view of the first step that is not done is shown

#### Scenario: Finished run
- **WHEN** the user opens `/runs/<id>` with no `step` and all five steps are done
- **THEN** the policy summary view, the last step, is shown, and the user can open sentence classification from the banner to see the results

#### Scenario: Analysis ends while the page is open
- **WHEN** the analysis finishes while the sentence classification view is open and no step was chosen in the address
- **THEN** the view moves on to the first step that is not done, which is the policy summary

#### Scenario: Old address
- **WHEN** the user loads `/runs/<id>?step=results`
- **THEN** the sentence classification view is shown

#### Scenario: Transcription finishes while the page is open
- **WHEN** the transcription of the open run ends and the page is watching it
- **THEN** the speaker segmentation view is shown and the address has `step=speakers`, so that the user can set the turn points before the next step

#### Scenario: Choose a step
- **WHEN** the user clicks the banner step "speaker segmentation"
- **THEN** that view is shown, the address has `step=speakers`, and the run stays open

#### Scenario: Summary step
- **WHEN** the user clicks "policy summary"
- **THEN** the policy summary view is shown with the summary and its button, and the results view does not show the summary

#### Scenario: Reload keeps the step
- **WHEN** the user reloads `/runs/<id>?step=speakers`
- **THEN** the speaker segmentation view is shown

#### Scenario: Unit step address
- **WHEN** the user clicks "unit splitting" in the banner
- **THEN** the unit step view is shown and the address has `step=units`

#### Scenario: Unit step ends while the page is open
- **WHEN** the unit step finishes while its view is open and no step was chosen in the address
- **THEN** the view moves on to sentence classification
