# app-shell Specification

## Purpose
Define the shell of the local app: the home page with the form and the tiles of recorded analyses, the header, the step banner with its step views, and the visual style rules that keep the pages readable.

## Requirements

### Requirement: The home page starts and reopens analyses
The address `/` SHALL show a video URL form at the top and, below it, one tile for each recorded run, newest first. The home page SHALL NOT show the content of any run. A link on the form SHALL load the built-in sample.

#### Scenario: Home page lists runs
- **WHEN** the user opens `/` and three runs are recorded
- **THEN** the form is shown and three tiles follow, newest first

#### Scenario: No runs yet
- **WHEN** the user opens `/` and no run is recorded
- **THEN** the form is shown and a short line says that no analysis exists yet

#### Scenario: Sample
- **WHEN** the user uses the sample link
- **THEN** the sample run is created and its analysis page opens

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

### Requirement: The home form opens the new analysis page
The home form SHALL require a YouTube video URL. When the user submits a valid URL, the app SHALL open `/new` with the URL in its address, as `/new?url=<encoded URL>`. An empty or invalid URL SHALL be refused on the home page with a message, and no page change SHALL occur.

#### Scenario: Valid URL
- **WHEN** the user submits a YouTube video URL on the home page
- **THEN** the app opens `/new?url=` with that URL

#### Scenario: Empty URL
- **WHEN** the user submits the home form with no URL
- **THEN** the home page asks for a URL and does not change page

#### Scenario: Reload the new analysis page
- **WHEN** the user reloads `/new?url=…` before transcription has started
- **THEN** the same URL is shown again and no run exists

### Requirement: The header is slim and shows no connection status
Every page SHALL show a header with the name "Debate Analyzer" that links to `/`. The header SHALL NOT show the status of the Jev connection or the running mode.

#### Scenario: Header on every page
- **WHEN** the user opens the home page, the new analysis page or any run
- **THEN** the header shows "Debate Analyzer" and a click on it opens `/`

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

### Requirement: Sentence classification and its results are one page
The sentence classification view SHALL show its controls (start, progress, cancel, continue and restart) and, below them, the results of the analysis as soon as the run has labels, also partial ones. It SHALL NOT show a gate message.

#### Scenario: Not started
- **WHEN** the user opens the sentence classification view of a run that has no labels
- **THEN** only the controls are shown, with no results and no message about missing results

#### Scenario: Running
- **WHEN** the analysis of the open run is running and some sentences are labelled
- **THEN** the progress and the cancel control are shown with the results of the labelled sentences below

#### Scenario: Interrupted
- **WHEN** the analysis failed or was cancelled and some sentences are labelled
- **THEN** the continue and restart controls are shown with the partial results below

### Requirement: A done step can be done again from the banner
A step that is done and has a server action SHALL show a redo action in the banner. Redo SHALL use the rules of the step: later steps are reset when an earlier step is done again, and the user SHALL confirm first when a later step is done, when the step sends the audio to an outside service (video source), or when it discards the user's own work (speaker segmentation, which drops the candidates and turn points the user set). 

#### Scenario: Redo with later steps done
- **WHEN** the user chooses redo on sentence classification and the summary is done
- **THEN** the app asks the user to confirm that the summary will be reset, and starts only after the user confirms

#### Scenario: Redo of the video source
- **WHEN** the user chooses redo on the video source
- **THEN** the app asks the user to confirm that the audio is sent again to the speech service, and starts only after the user confirms

#### Scenario: Redo of speaker segmentation
- **WHEN** the user chooses redo on speaker segmentation and no later step is done
- **THEN** the app asks the user to confirm that the candidates and turn points set so far are dropped, and starts only after the user confirms

#### Scenario: Redo without later results
- **WHEN** the user chooses redo on the policy summary
- **THEN** the summary starts again with no further question

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the low-confidence notice (only when some units are below the threshold), the section filter with the composition, attack matrix and panel, the exchanges, the unit list

#### Scenario: Sentence list
- **WHEN** the unit list is shown
- **THEN** it has the columns time, speaker, unit text, category, detail, speech act and confidence, shows 20 units at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N units" in the notice
- **THEN** the unit list is filtered to the units below the threshold and scrolled into view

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

### Requirement: The speaker step is named speaker segmentation
The step that was named "who is speaking" SHALL be named "speaker segmentation" (發言者分段) in the banner, the page title, the tiles and every message.

#### Scenario: Label
- **WHEN** any page shows the name of the second step
- **THEN** the name is "speaker segmentation" and the old name appears nowhere

### Requirement: The style is low contrast and stays readable
The app SHALL use greyed whites and blacks, desaturated colors and one system font stack. Body text SHALL have a contrast ratio of at least 4.5:1 with its background, and large text and controls at least 3:1. The four sentence categories SHALL stay different from each other without relying on color alone, by a text label or mark. Every control SHALL show a visible focus ring, and the pages SHALL work at a width of 375 px without sideways scrolling of the page.

#### Scenario: Text contrast
- **WHEN** the text and background colors of the pages are checked
- **THEN** body text is at least 4.5:1 and large text at least 3:1

#### Scenario: Categories
- **WHEN** a sentence of each category is shown
- **THEN** each has its category name or mark in addition to its color

#### Scenario: Keyboard focus
- **WHEN** the user moves through the controls with the keyboard
- **THEN** each control shows a visible focus ring

#### Scenario: Narrow screen
- **WHEN** the page is shown at a width of 375 px
- **THEN** the page does not scroll sideways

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

### Requirement: The unit list shows and edits the details and the speech act of a unit
Each row of the unit list SHALL show, after the category, a detail column that depends on the category (the topic for self-promotion, the target for attack, the defense method for defense, nothing for other), and then a speech-act column (question, assertion or other). The category, the detail and the speech act SHALL all be editable in the list, and the model's own values SHALL stay unchanged. For an analysis of versions 1 to 3, the rows are its sentences.

#### Scenario: Self-promotion
- **WHEN** a unit has the category self-promotion
- **THEN** the detail column offers policy and character, with the topic of the unit chosen

#### Scenario: Attack
- **WHEN** a unit has the category attack
- **THEN** the detail column offers each candidate and none, with the target of the unit chosen

#### Scenario: Defense
- **WHEN** a unit has the category defense
- **THEN** the detail column offers denial, shifting blame, minimizing, promising to correct and apology, with the defense method of the unit chosen

#### Scenario: Speech act
- **WHEN** a unit is shown in the list
- **THEN** the speech-act column offers question, assertion and other, with the value of the unit chosen

#### Scenario: Speech act not analyzed
- **WHEN** a row is from an analysis made before speech acts existed
- **THEN** the speech-act column shows no value chosen until the user chooses one

#### Scenario: Other
- **WHEN** a unit has the category other
- **THEN** the detail column is empty for it

#### Scenario: Change the category
- **WHEN** the user changes a unit from attack to defense
- **THEN** the detail column shows the defense method control for it, and the earlier target is kept but not shown

#### Scenario: Change a detail
- **WHEN** the user chooses another target for an attack unit
- **THEN** the change is saved, the attack matrix and the panel use the new target at once, and the model's own value is not changed

#### Scenario: Value the control does not offer
- **WHEN** the model gave the target host for an attack unit
- **THEN** the control shows host as well and the value stays until the user changes it

#### Scenario: Not chosen
- **WHEN** a defense unit has no defense method that the control offers
- **THEN** the control shows that nothing is chosen until the user chooses

#### Scenario: Back to the model's value
- **WHEN** the user chooses the value the model gave
- **THEN** no correction is kept for that field

### Requirement: The results show the exchanges as a table
The results SHALL show an exchanges panel with one table: for each candidate and for question rounds and cross-examination, how many questions put to the candidate were answered, answered by implication or not answered, and the most frequent types of non-reply. The panel SHALL NOT show the chains for now; how to show the chains, and where the user changes judgments, follow-up kinds and parents, is left to a later change.

#### Scenario: Counts
- **WHEN** the run has judgments of questions in question rounds and cross-examination
- **THEN** the table shows the counts per candidate and kind of section, using the corrected values

#### Scenario: No chains
- **WHEN** the run has chains
- **THEN** the panel shows only the table, with no chain, unit or control

#### Scenario: Not analyzed
- **WHEN** the run has no reply links
- **THEN** the panel says that the exchanges are not analyzed and that doing the analysis again makes them
