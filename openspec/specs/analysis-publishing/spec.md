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

### Requirement: The published bundle holds nothing private
The bundle SHALL NOT hold the reference transcript, source address, video description, model probabilities, model names or model costs, and SHALL NOT hold defense links, an evidence flag or a promise flag. Of the confidence numbers it SHALL hold only those of the category and the topic of a unit, and only when the published value is the answer of Jev (not changed by the recheck and not changed by the user). It SHALL mark a category or topic that the recheck model checked, when the user did not change it, and SHALL NOT hold the answer of Jev that the recheck replaced, the target or defense confidences, or the name of the recheck model.

#### Scenario: Nothing private
- **WHEN** a run has a reference transcript, a source address and a video description and is published
- **THEN** none of them is in the bundle

#### Scenario: No model data
- **WHEN** an analysis is published
- **THEN** the bundle has no model probabilities, model names, model costs, defense links, evidence flags or promise flags, and no confidence of a target or a defense type

#### Scenario: Card data
- **WHEN** a unit has 類別 攻擊 from Jev with 87 %, and 主題 that the recheck changed from 政策 to 人格
- **THEN** the bundle holds 攻擊 with 0.87, and for the topic only 人格 with the recheck mark: no confidence and not 政策

#### Scenario: A field the user changed
- **WHEN** the user changed the category of a unit
- **THEN** the bundle holds the user value for the category with no confidence and no recheck mark

### Requirement: The published bundle holds what the public pages show
The bundle SHALL hold what the public pages show: title, video id, duration, candidates, the units with their times, speakers and text, and for each candidate unit the category, topic, target and defense type, with all manual corrections applied. It SHALL also hold the link of each unit that asks, replies or is a setup (the units that are replied to with the positions of the answered sentences), the discussion points, each with its title and units, the sections as ranges of positions in the bundle's units, and the policy summary when it exists. It SHALL NOT hold an answer judgment or a reaction kind. The public pages SHALL compute the tracks and the graphs from the links as the app does.

#### Scenario: Corrections applied
- **WHEN** the user changed a sentence from attack to other and then publishes
- **THEN** the bundle gives that sentence the category other

#### Scenario: Details corrected
- **WHEN** the user changed the target of an attack sentence and then publishes
- **THEN** the bundle gives that sentence the new target

#### Scenario: Points corrected
- **WHEN** an analysis with points is published
- **THEN** the bundle has each point with the title and the units that the analysis saved

#### Scenario: Sections follow the units
- **WHEN** an analysis with exchanges is published and its cross-examination section starts at the unit that is the 40th unit of the bundle
- **THEN** the section in the bundle starts at position 39 of the bundle's units, and the public pages put that unit in the cross-examination

#### Scenario: Host questions
- **WHEN** an analysis is published and a media unit asks a question that both candidates reply to
- **THEN** the bundle has the link of the media unit and of each answer unit, and the public explore page draws a line from each answer to the question

#### Scenario: Replies of an attack
- **WHEN** a unit of the attacked candidate replies to an attack and the analysis is published
- **THEN** the public attack panel shows that unit as a reply, and the bundle has no `roles` and no parent on the unit labels

#### Scenario: No summary
- **WHEN** the run has no policy summary
- **THEN** the bundle has none and the public page shows no summary

#### Scenario: No judgment
- **WHEN** an analysis with links is published
- **THEN** the bundle has no `judgments` and no `reactions`

### Requirement: The examples folder has the public collections
The file `collections.json` in the examples folder SHALL list the local collections in their order, with their ids and names, and in each only the runs that are published. A collection with no published run SHALL NOT be listed. The file SHALL be written again after every change of a collection, every move of a run, every publish and every unpublish, so that a change of a collection needs no republish; it SHALL NOT be written when nothing is published and the file does not exist. A change of a collection SHALL NOT mark the published copy as changed.

#### Scenario: Rename
- **WHEN** the user renames a collection that has a published run
- **THEN** `collections.json` in the examples folder has the new name, and the publish control still says that the published copy is current

#### Scenario: Unpublished run
- **WHEN** a collection has one published run and one that is not published
- **THEN** `collections.json` in the examples folder lists only the published run in that collection
