# Spec Delta

## MODIFIED Requirements

### Requirement: Step 1 of a saved run shows the candidate card
The video source view of a saved run SHALL show the candidate card of the design: a row for each candidate with the number circle, name and ballot number, and the host. The card SHALL be editable while no transcription runs and locked while one runs and for the built-in sample. When it is editable it SHALL have a button to find the candidates again, which is the only place to do it.

#### Scenario: Rename and renumber
- **WHEN** the user changes a name or a ballot number and leaves the field or presses Enter
- **THEN** the change is saved and the speaker segmentation view shows the same list

#### Scenario: Empty name
- **WHEN** the user clears a name and leaves the field
- **THEN** the old name comes back and nothing is saved

#### Scenario: Drag a row
- **WHEN** the user drags a row by its number circle, or presses the arrow keys on the circle
- **THEN** the order changes, the numbers follow the order, and the change is saved with the same confirmation as other changes when the run has an analysis

#### Scenario: Add and delete
- **WHEN** the user adds a candidate with a name, or deletes one
- **THEN** the list changes and is saved, and a deleted candidate's turn points become the host's

#### Scenario: Locked during the transcription
- **WHEN** the transcription of the run is running, the first time or after a redo
- **THEN** the card is visible with the candidates the run already has, every field is disabled and there is no add, delete, drag or find-again control

#### Scenario: Find again
- **WHEN** the card is editable and the user presses the find-again button
- **THEN** the search runs again, the result is merged into the card as the specification of finding again says, and the step 2 view only shows the list

#### Scenario: Editable again
- **WHEN** the transcript is ready and the speaker step is done
- **THEN** the card is editable again

#### Scenario: Sample
- **WHEN** the user opens step 1 of the built-in sample
- **THEN** the candidates are shown without add, delete or find-again controls and the fields are disabled

## ADDED Requirements

### Requirement: The video title and thumbnail stay during the transcription
The video source view SHALL show the thumbnail and the title of the video while the transcription runs, the first time and after a redo, and after a reload. The new analysis page SHALL show the title of the video that the search read, with the address below it, and SHALL keep showing it after the user starts the transcription.

#### Scenario: Transcription running
- **WHEN** the transcription of a run is running and the user opens or reloads step 1
- **THEN** the thumbnail and the title of the video are shown, and the title is not the address

#### Scenario: New analysis page
- **WHEN** the search has read the title of the video
- **THEN** the new analysis page shows the title with the address below it

### Requirement: Redoing a step clears the results of the later steps at once
When the user does a step again, or changes something that makes the later results invalid, the page SHALL clear the results of every later step at once and show them as not done, without waiting for a reload. Redoing the video source SHALL also clear the transcript and the turn points, and SHALL keep the candidates and the reference transcript for the new transcription. When the new transcript is ready, the page SHALL find the candidates and the suggested turn points again.

#### Scenario: Redo of the video source
- **WHEN** the user redoes the video source and confirms
- **THEN** the banner shows no later step as done, the transcript and the turn points are empty, and the candidate card and the reference field stay visible and locked

#### Scenario: New transcript ready
- **WHEN** the new transcription ends while the page is open
- **THEN** the page finds the candidates and the suggested turn points again and the speaker segmentation view shows them

#### Scenario: Redo of the sentence classification
- **WHEN** the user starts the analysis again and a policy summary exists
- **THEN** the policy summary is cleared at once and its step shows as not done

### Requirement: Only cancel is offered while the analysis runs
While the analysis of a run is running, the sentence classification view SHALL show the cancel button and SHALL NOT show the start button. The start button SHALL be shown again when the analysis stops.

#### Scenario: Running
- **WHEN** the analysis is running
- **THEN** the cancel button is shown and the start button is not

#### Scenario: Stopped
- **WHEN** the analysis is done, cancelled or failed
- **THEN** the start button is shown again

### Requirement: Step 1 of a saved run shows the reference transcript
The video source view of a saved run that comes from a video address SHALL show the reference transcript card of the design with the text the user gave (empty when none). While no transcription runs, the text SHALL be editable, with a note that a change is used when the step is done again; the redo SHALL use the text in the field, and an empty field SHALL remove the saved reference. While the transcription runs, the card SHALL stay visible with the field disabled.

#### Scenario: Saved text is shown
- **WHEN** the user opens step 1 of a run that was made with a reference transcript
- **THEN** the field holds that text

#### Scenario: Redo with another text
- **WHEN** the user changes the text and does the step again
- **THEN** the new transcription uses the text in the field

#### Scenario: Empty field
- **WHEN** the user clears the field and does the step again
- **THEN** the saved reference is removed and the new transcription does not use it

#### Scenario: Locked during the transcription
- **WHEN** the transcription is running
- **THEN** the card is visible and the field is disabled

### Requirement: Candidate numbers fill in by themselves and follow the order
A candidate without a ballot number SHALL get the smallest number that no other candidate uses, when the candidates are found and when one is added. When the user drags a row to a new place, the set of numbers the candidates had SHALL be handed out again in the new order. This SHALL work on the new analysis page and on the candidate card of step 1.

#### Scenario: Numbers filled in
- **WHEN** the search finds candidates without numbers, or the user adds a candidate
- **THEN** each gets the smallest free number

#### Scenario: Drag a row
- **WHEN** the user drags the third of the numbers 1, 2, 3 to the first place
- **THEN** that candidate has 1 and the others have 2 and 3 in their order

#### Scenario: Numbers that are not 1, 2, 3
- **WHEN** the candidates have the numbers 3, 5 and 7 and the user drags a row
- **THEN** the numbers are still 3, 5 and 7, handed out in the new order
