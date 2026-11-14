# analysis-publishing Specification

## Purpose
Let the user copy a finished analysis from the local app to the `examples/` folder as a small bundle, so that the static public website can show it, and let the user update or remove it later.

## Requirements

### Requirement: A finished analysis can be published from the sentence classification page
When the analysis of the open run is done, the sentence classification view SHALL show a publish control. Publishing SHALL copy a bundle of the analysis to the examples folder and add the analysis to the index. Before the first publish of a run, the app SHALL ask the user to confirm that its sentences, categories and policy summary can be read by anyone who gets the examples folder. The control SHALL NOT be shown while the analysis is not done.

#### Scenario: Publish
- **WHEN** the user presses publish on a run whose analysis is done and confirms
- **THEN** the bundle of that run is in the examples folder and the run is in the index

#### Scenario: Not done
- **WHEN** the analysis is running, failed, cancelled or not started
- **THEN** no publish control is shown

#### Scenario: Confirmation refused
- **WHEN** the user presses publish and then cancels the question
- **THEN** nothing is copied and nothing is added to the index

### Requirement: The index lists the published analyses
The file `index.json` in the examples folder SHALL list each published analysis, newest first, with its id, title, video id, candidate names, duration and publish date. The bundle of an analysis SHALL be the file `<id>.json` in the same folder. A file SHALL be written so that a failure never leaves half a file.

#### Scenario: Newest first
- **WHEN** two analyses are published, one after the other
- **THEN** the index lists the later one first

#### Scenario: Interrupted write
- **WHEN** writing a bundle fails half way
- **THEN** the old file, if any, is unchanged and the index still lists only complete bundles

### Requirement: Publishing again replaces the bundle and unpublishing removes it
Publishing an analysis that is already published SHALL replace its bundle and keep its first publish date. Unpublishing SHALL remove its bundle and its index entry, and the control SHALL go back to the publish state.

#### Scenario: Publish again
- **WHEN** the user fixes a category and publishes again
- **THEN** the bundle has the new category and the index keeps the first publish date

#### Scenario: Unpublish
- **WHEN** the user takes a published analysis away
- **THEN** its bundle file and its index entry are gone and the control offers publish again

### Requirement: The control shows whether the published copy is current
The control SHALL show one of three states: not published; published, with the publish date; published but changed since (the analysis, a category correction or the summary is different from the bundle). In the third state it SHALL offer to publish again.

#### Scenario: Current
- **WHEN** a run is published and nothing changed
- **THEN** the control shows the publish date and an unpublish action

#### Scenario: Changed since
- **WHEN** the user changes a category of a published run
- **THEN** the control says the published copy is out of date and offers publish again

### Requirement: The examples folder is in the project folder and can be moved
The examples folder SHALL be `examples/` in the folder where the app runs, unless the environment variable `EXAMPLES_DIR` names another one. The folder SHALL NOT be ignored by git, so that it can be committed with the public site.

#### Scenario: Default place
- **WHEN** `EXAMPLES_DIR` is not set and the user publishes
- **THEN** the files are in `examples/` in the project folder

#### Scenario: Another place
- **WHEN** `EXAMPLES_DIR` names a folder
- **THEN** the files are in that folder and `examples/` is not touched

### Requirement: The published bundle holds only what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, and for each unit the category, topic, target, defense type, speech act, parent and follow-up kind, with all manual corrections applied. It SHALL also hold the discussion points that have two units or more, each with its title and units, the sections as ranges of positions in the bundle's units, the moderator and media units that are questions, the answered value and type of non-reply of each question for each candidate, and the policy summary when it exists. The public attack panel SHALL take the replies of an attack from the parents.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

#### Scenario: Link and judgment corrected
- **WHEN** the user changed the parent of a unit and the type of non-reply of a question and then publishes
- **THEN** the bundle has the new parent and the new type

#### Scenario: Points corrected
- **WHEN** the user put a unit into a second discussion point and changed a title and then publishes
- **THEN** the bundle has the unit in both points and the new title

#### Scenario: Sections follow the units
- **WHEN** an analysis with reply links is published and its cross-examination section starts at the unit that is the 40th unit of the bundle
- **THEN** the section in the bundle starts at position 39 of the bundle's units, and the public pages put that unit in the cross-examination

#### Scenario: Host questions
- **WHEN** an analysis with reply links is published and the moderator has one question unit and three procedural units
- **THEN** the bundle names the question unit and not the other three, and the public explore page gives the answers to it the tag 答

#### Scenario: Replies of an attack
- **WHEN** a unit of the attacked candidate has an attack as its parent and the analysis is published
- **THEN** the public attack panel shows that unit as a reply, and the bundle has no `links`

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary

### Requirement: The published bundle holds nothing private
The bundle SHALL NOT hold the reference transcript, source address, video description, confidence numbers, model probabilities, model names, model costs or the host acts, and SHALL NOT hold defense links, an evidence flag or a promise flag.

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No model data
- **WHEN** an analysis is published
- **THEN** the bundle has no confidence numbers, model names, model costs, host acts, defense links, evidence flags or promise flags
