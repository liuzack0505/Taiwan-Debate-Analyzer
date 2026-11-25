# app-shell Specification

## Purpose
Define the shell of the local app: the home page with the form and the tiles of recorded analyses, the header, the step banner with its step views, and the visual style rules that keep the pages readable.

## Requirements

### Requirement: The home page starts and reopens analyses
The address `/` SHALL show a video URL form at the top and, below it, the recorded runs: the collections at the left and the tiles of the chosen collection at the right, newest first. The heading over the tiles SHALL be the name of the chosen collection. The home page SHALL NOT show the content of any run. A link on the form SHALL load the built-in sample.

#### Scenario: Home page lists runs
- **WHEN** the user opens `/?collection=<id>` and three runs are in that collection
- **THEN** the form is shown, the heading is the name of the collection and three tiles follow, newest first

#### Scenario: No runs yet
- **WHEN** the user opens `/` and no run is recorded
- **THEN** the form is shown and a short line says that no analysis exists yet

#### Scenario: Sample
- **WHEN** the user uses the sample link
- **THEN** the sample run is created and its analysis page opens

### Requirement: A tile shows the key facts of a run and opens it
Each tile SHALL show the video thumbnail, the title, the candidate names, one progress mark for each of the five steps, and the creation time. A click on a tile SHALL open `/runs/<id>`. A run that cannot be read SHALL show a tile that says so and does not open. A tile SHALL show a neutral picture when the run has no video or the thumbnail does not load.

Each tile SHALL have a delete button. Unreadable tiles SHALL have one too. A click on the delete button SHALL NOT open the run. It SHALL show a confirmation in the tile. The confirmation SHALL name the run, SHALL say that the delete cannot be undone, and SHALL have a delete button and a cancel button. The page SHALL NOT use a browser dialog. When the run is published or a step is running, the confirmation SHALL also say that the delete unpublishes the run or stops the step. When the user confirms, the tile SHALL go away without a reload of the page. When the delete fails, the tile SHALL stay and show the error.

#### Scenario: Open from a tile
- **WHEN** the user clicks the tile of a run
- **THEN** the address becomes `/runs/<id>` and that run opens

#### Scenario: Unreadable run
- **WHEN** a run folder cannot be read
- **THEN** its tile says that the record cannot be read and a click does nothing

#### Scenario: No thumbnail
- **WHEN** the run is the built-in sample or the thumbnail fails to load
- **THEN** the tile shows a neutral picture and all other facts

#### Scenario: Delete from a tile
- **WHEN** the user clicks the delete button of a tile and then confirms
- **THEN** the tile goes away, the other tiles stay, and the address stays `/`

#### Scenario: Cancel the delete
- **WHEN** the user clicks the delete button of a tile and then cancels
- **THEN** the confirmation goes away, and the run and its tile stay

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
Every page SHALL show a header with the name "Debate Analyzer" that links to `/`, and links to 「首頁」 (`/`) and 「設定」 (`/settings`); the link of the open page SHALL be marked as current. The header SHALL NOT show the status of the Jev connection or the running mode.

#### Scenario: Header on every page
- **WHEN** the user opens the home page, the new analysis page or any run
- **THEN** the header shows "Debate Analyzer" and a click on it opens `/`

#### Scenario: Settings link
- **WHEN** the user clicks 「設定」 in the header
- **THEN** the settings page opens and 「設定」 is marked as the current page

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

### Requirement: The pages show what the design shows
The home page, the new analysis page, speaker segmentation and sentence classification (with its results and its publish control) SHALL show the parts of the reviewed design and no other permanent parts. The results SHALL NOT show a candidate profile or a video.

#### Scenario: Home page
- **WHEN** the user opens `/`
- **THEN** the form, the four steps, the run tiles and a note on where results are kept and what is sent to OpenRouter are shown, and nothing else

#### Scenario: Results on the sentence classification page
- **WHEN** the user opens the sentence classification view of a run with labels
- **THEN** the parts are in this order: the controls, the download buttons and the publish control, the notices, and the three tabs 統計, 單位 and 討論點 with the content of the selected tab

#### Scenario: Sentence list
- **WHEN** the unit list is shown
- **THEN** it has the columns time, speaker, unit text, category, detail and confidence, shows 20 units at first, and "show more" adds the next 20

#### Scenario: Low-confidence notice
- **WHEN** the user presses "only these N units" in the notice
- **THEN** the 單位 tab is selected, and the unit list is filtered to the units below the threshold and scrolled into view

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

### Requirement: The style is low contrast and stays readable
The app SHALL use greyed whites and blacks, desaturated colors and one system font stack. Body text SHALL have a contrast ratio of at least 4.5:1 with its background, and large text and controls at least 3:1. The four sentence categories SHALL stay different from each other without relying on color alone, by a text label or mark. Every control SHALL show a visible focus ring, and the pages SHALL work at a width of 375 px without sideways scrolling of the page.

The focus ring SHALL be a 2 px line in the focus colour. The focus colour SHALL have a contrast of at least 3:1 with the page background, the card background and the hover tint, in light mode and in dark mode. The ring SHALL show for keyboard focus. It SHALL NOT show after a mouse click. This SHALL also apply to the clickable text that is not a button: the units of the explore page and the lines of the transcript. A tint SHALL NOT be the only mark of keyboard focus.

#### Scenario: Text contrast
- **WHEN** the text and background colors of the pages are checked
- **THEN** body text is at least 4.5:1 and large text at least 3:1

#### Scenario: Categories
- **WHEN** a sentence of each category is shown
- **THEN** each has its category name or mark in addition to its color

#### Scenario: Keyboard focus
- **WHEN** the user moves through the controls with the keyboard
- **THEN** each control shows a visible focus ring

#### Scenario: Keyboard focus on reading text in dark mode
- **WHEN** in dark mode the user presses Tab to move to the next unit of the explore article
- **THEN** that unit shows a 2 px ring in the focus colour, which is clearly different from the background

#### Scenario: No ring after a mouse click
- **WHEN** the user clicks a unit of the explore article with the mouse
- **THEN** the unit shows no focus ring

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
While the analysis of a run is running, the sentence classification view SHALL show the cancel button and SHALL NOT show the start button. The start button SHALL be shown again when the analysis stops. When the analysis is done, the view SHALL show "下一步" as the main button and "重新分析".

#### Scenario: Running
- **WHEN** the analysis is running
- **THEN** the cancel button is shown and the start button is not

#### Scenario: Stopped
- **WHEN** the analysis is cancelled or failed
- **THEN** the start button is shown again

#### Scenario: Done
- **WHEN** the analysis is done
- **THEN** the card shows "下一步", "重新分析", and the download and publish buttons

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

### Requirement: Every step starts with the same header
Under the step banner, the view of every step SHALL start with the video title, then the step name as the page heading, then one card. The card SHALL hold one or two lines about the step, the step's notices and errors, and all the buttons of the step. No step SHALL show its buttons anywhere else on the page.

#### Scenario: Same order on every step
- **WHEN** the user opens any of the five steps of a saved run
- **THEN** the page shows, from the top, the video title, the step name and one card with the step's lines and buttons

#### Scenario: Lines before and after
- **WHEN** the unit step has turns that are not cut yet
- **THEN** its card says how many turns there are and gives the estimate for the turns not cut; when all are cut, it says how many units came out

#### Scenario: Estimate for a paid model
- **WHEN** a step calls a paid model and its model is the default Claude Haiku 5.5
- **THEN** the card gives a rough token count and a rough cost in US dollars, and with another model only the token count

#### Scenario: Speaker step
- **WHEN** the user opens the speaker step
- **THEN** its card shows the turn points, the turns and the turn model estimate, and the unknown speakers if there are any; it shows no classification estimate ("候選人發言共 …") and no model note, and the page has no footer under the transcript

### Requirement: Every step has the same four buttons
Each step SHALL offer a start button, a cancel button, a next button and a redo button, shown by the step's state, with these labels: 影片來源 開始轉錄 / 取消 / 下一步 / 重新轉錄; 發言者分段 開始建議 / 取消 / 下一步 / 重新建議; 切分單位 開始切分 / 取消 / 下一步 / 切分變動的 N 輪 and 全部重新切分; 逐句分類 開始分析 / 取消 / 下一步 / 重新分析; 政見摘要 產生結論 / 取消 / 重新產生 (no next button). The next button SHALL read only "下一步".

#### Scenario: Not started
- **WHEN** a step has not run
- **THEN** its card shows the start button and no next or redo button

#### Scenario: Running
- **WHEN** a step is running
- **THEN** its card shows the progress and "取消", and no start, next or redo button

#### Scenario: Stopped part way
- **WHEN** the analysis or the summary stopped with some results saved
- **THEN** the start button continues and does only the missing part, and the redo button does the whole step again

#### Scenario: Done
- **WHEN** a step is done and a later step exists
- **THEN** its card shows "下一步" as the main button and the redo button, and "下一步" opens the next step

#### Scenario: Redo asks first
- **WHEN** the user presses the redo button of a step whose later steps have results
- **THEN** a confirmation is shown before anything is cleared

#### Scenario: Cancel the speaker suggestions
- **WHEN** the user presses "取消" while the speaker suggestions run
- **THEN** the request stops and no marks change

#### Scenario: Speaker step runs only the turn model again
- **WHEN** the user presses "重新建議" in the speaker step
- **THEN** only the turn model runs, giving the speaker and the kind of each turn; the turn points the user placed and the kinds the user chose stay, the candidates are not found again, and no turn point is placed except from the voice changes of the transcription

#### Scenario: Unit step redo choices
- **WHEN** the unit step is done and 5 turns changed in the speaker step
- **THEN** its card shows "下一步", "切分變動的 5 輪" and "全部重新切分"; the first cuts only those 5 turns, and the second discards all units and cuts every turn after the redo confirmation

#### Scenario: Nothing changed
- **WHEN** the unit step is done and no turn changed
- **THEN** "切分變動的 N 輪" is not shown, and "全部重新切分" is

### Requirement: The speaker step is named speakers and sections
The second step SHALL be named "講者與段落" (speakers and sections) in the banner, the page title, the home page steps and every message.

#### Scenario: Label
- **WHEN** any page shows the name of the second step
- **THEN** the name is "講者與段落" and the name "發言者分段" appears nowhere

### Requirement: A done step is done again from its own card
The step banner SHALL NOT show a redo action. A step SHALL be done again only from the redo button in its own card (重新轉錄, 重新建議, 全部重新切分, 重新分析, 重新產生). Redo SHALL use the rules of the step: later steps are reset when an earlier step is done again, and the user SHALL confirm first when a later step is done, or when the step sends the audio to an outside service (video source).

#### Scenario: No redo in the banner
- **WHEN** the user opens a run where every step is done
- **THEN** the banner shows the five steps and their states and no redo button

#### Scenario: Redo with later steps done
- **WHEN** the user presses 重新分析 and the summary is done
- **THEN** the app asks the user to confirm that the summary will be reset, and starts only after the user confirms

#### Scenario: Redo of the video source
- **WHEN** the user presses 重新轉錄
- **THEN** the app asks the user to confirm that the audio is sent again to the speech service, and starts only after the user confirms

#### Scenario: Redo without later results
- **WHEN** the user presses 重新產生 on the policy summary
- **THEN** the summary starts again with no further question

### Requirement: The analysis card offers to redo only the reply analysis
When an analysis has a label for every candidate unit and no job runs, the card of the sentence classification step SHALL show the button 「只重做交鋒分析」 with a line that gives the estimate of the exchange pass when an exchange model is used. The button SHALL start the reply passes with no confirmation, because no later result is removed. It SHALL be disabled when the analysis cannot start.

#### Scenario: Done analysis
- **WHEN** the analysis is done
- **THEN** the card shows 「下一步」, 「重新分析」 and 「只重做交鋒分析」, and a line 「只重做交鋒分析粗估約 …」

#### Scenario: Running
- **WHEN** the reply passes run
- **THEN** the card shows the progress and 「取消」, and no 「只重做交鋒分析」

### Requirement: The card says which part of the analysis stopped
When the analysis stopped after every candidate unit had a label, the card SHALL say that the reply analysis stopped, not the classification, and 「開始分析」 SHALL continue only the missing reply parts.

#### Scenario: Stopped in the reply passes
- **WHEN** the user cancelled the reply passes
- **THEN** the card says 「回應分析中斷」, and the results still show every label

### Requirement: The unit list is a list of cards on a phone
When the window is narrower than 600 px, the unit list SHALL show each unit as a card: the time, the speaker and the category on the first line, the unit text below them with the full width of the card, and then the detail and the confidence, each with its column name. The category and the detail SHALL stay editable in the card.

#### Scenario: Unit list on a phone
- **WHEN** the user opens the results in a window 390 px wide
- **THEN** each unit is a card, the category is on the line of the time and inside the window, and the unit text is almost as wide as the card

#### Scenario: Unit list on a desktop
- **WHEN** the window is 1440 px wide
- **THEN** the unit list is a table with the columns time, speaker, unit text, category, detail and confidence

### Requirement: Names and counts in tables do not break
In every table of the app, a candidate name SHALL NOT break inside the name, and a count SHALL stay on the same line as the last word of its label. The attack matrix SHALL fit in 358 px (a 390 px window with its margins) without a sideways scroll.

#### Scenario: Names and counts
- **WHEN** the attack matrix is shown in a window 390 px wide
- **THEN** no candidate name breaks, and the table does not scroll sideways

### Requirement: Candidate cards fill the row
The composition cards and the policy summary cards SHALL use as many columns as fit (each at least 320 px wide), so that two candidates fill the row and no empty column is left. A narrow window SHALL show one card per row.

#### Scenario: Two candidates
- **WHEN** a run with two candidates is shown in a window 1440 px wide
- **THEN** the two composition cards and the two summary cards each fill half of the row

#### Scenario: Three candidates
- **WHEN** a run with three candidates is shown in a window 1280 px wide
- **THEN** the three composition cards are on one row

### Requirement: A step card has one filled button
Each step card SHALL show at most one filled button at a time: the main action of the step (start, next, or the action that continues the step). The publish button (「發佈到公開網站」 and 「重新發佈」) SHALL be an outline button, and its text SHALL have a contrast of at least 4.5:1 in light and dark mode.

#### Scenario: Done analysis
- **WHEN** the analysis is done and not published
- **THEN** 「下一步」 is the only filled button, and 「發佈到公開網站」 is an outline button

### Requirement: The step banner is one row on a phone
When the window is narrower than 760 px, the step banner SHALL be one row: each step is its state circle, and only the open step also shows its name. Each step SHALL stay a button that the user can press, with its number, name and state as its accessible name. The banner SHALL be less than 70 px high.

#### Scenario: Phone
- **WHEN** the user opens a run in a window 390 px wide
- **THEN** the banner is one row less than 70 px high, it shows the five circles and the name of the open step, and a press on another circle opens that step

#### Scenario: Desktop
- **WHEN** the window is 1440 px wide
- **THEN** the banner shows the five steps with their names, as before

### Requirement: The step list on the home page is not a control
The five steps on the home page SHALL be a flat numbered list with the name of each step and one line about it. The list SHALL NOT look like a control: no card, no shadow, no pointer cursor and no hover or press effect. No step in the list SHALL be a link or a button.

#### Scenario: Home page steps
- **WHEN** the user opens `/` and moves the pointer over a step of the list
- **THEN** the step shows its number, name and one line, and nothing changes under the pointer

### Requirement: Font sizes come from one scale
The stylesheet SHALL define a type scale of ten sizes as tokens (`--fs-2xs` 12 px, `--fs-xs` 13 px, `--fs-s` 14 px, `--fs-m` 15 px, `--fs-body` 17 px, `--fs-l` 20 px, `--fs-xl` 24 px, `--fs-2xl` 32 px, `--fs-3xl` 44 px, `--fs-hero` 60 px). A new or changed rule SHALL use these tokens and SHALL NOT add a font size in pixels.

#### Scenario: Changed component
- **WHEN** a rule of the unit list, the section band, the banner, the unit step or the settings page is changed
- **THEN** its font size is one of the tokens

### Requirement: The results of step 4 are in three tabs
Below the card of the sentence classification step and its notices, the results SHALL be in three tabs in this order: 統計, 單位 and 討論點. Only the selected tab SHALL show its content. 統計 SHALL be selected when the step opens, unless the address names a tab. The 討論點 tab SHALL show the number of points. The tabs SHALL work with the arrow keys, and the selected tab SHALL be in the address so that a reload keeps it.

#### Scenario: Open
- **WHEN** the user opens step 4 of a run with labels
- **THEN** the 統計 tab is selected and shows the section filter with the composition, and the attack matrix and panel, and no exchanges table

#### Scenario: Units
- **WHEN** the user selects 單位
- **THEN** the low-confidence notice (when some units are below the threshold) and the unit list show, and the statistics do not

#### Scenario: Link to a tab
- **WHEN** the user opens the address of step 4 with the 討論點 tab
- **THEN** the 討論點 tab is selected

#### Scenario: Keyboard
- **WHEN** the focus is on the 統計 tab and the user presses the right arrow key
- **THEN** the 單位 tab is selected and has the focus

### Requirement: The unit list shows the details of a unit
Each row of the unit list SHALL show, after the category, a detail column that depends on the category (the topic for self-promotion, the target for attack, the defense method for defense, nothing for other). The category and the detail SHALL be editable in the list, and the model's own values SHALL stay unchanged. The list SHALL NOT have a column for the role of a unit in the exchanges.

#### Scenario: Self-promotion
- **WHEN** a unit has the category self-promotion
- **THEN** the detail column offers policy and character, with the topic of the unit chosen

#### Scenario: Attack
- **WHEN** a unit has the category attack
- **THEN** the detail column offers each candidate and none, with the target of the unit chosen

#### Scenario: Defense
- **WHEN** a unit has the category defense
- **THEN** the detail column offers denial, shifting blame, minimizing, promising to correct and apology, with the defense method of the unit chosen

#### Scenario: No exchange column
- **WHEN** a unit replies to nothing and asks for an answer
- **THEN** its row shows the category and the detail, and no 交鋒 column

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

### Requirement: Every page has the same frame
The site header and the content of every page (the home page, the settings page, each step of a run, and the pages of the public site) SHALL use one frame: 1,200 px wide at most, with a padding of 16 px on each side, so the content is 1,168 px wide at most. The content of the 統計, 單位 and 討論點 tabs of step 4 SHALL have the width and the left edge of the frame, so that a change of tab or of step does not change the frame. A part that has a smaller width of its own (the home hero, the home form, an intro line) SHALL keep it. The explore page SHALL fill the window and has no frame.

#### Scenario: Change the tab
- **WHEN** the window is 1440 px wide and the user selects 統計, then 單位, then 討論點
- **THEN** the content of each tab is 1,168 px wide and starts at the same left position

#### Scenario: The step card
- **WHEN** the window is 1440 px wide
- **THEN** the card of the sentence classification step and the header start at the same left position as the tabs, and the card is 1,168 px wide

#### Scenario: A narrow window
- **WHEN** the window is 390 px wide
- **THEN** the content stops 16 px from each edge of the window and the page does not scroll sideways

### Requirement: The home page shows one collection at a time
The list at the left of the tiles SHALL show the collections in the user order and 「未歸類」 last, each with its number of runs. A click on a name SHALL show the tiles of that collection and SHALL put it in the address as `?collection=<id>` (`unsorted` for 「未歸類」) without a new history entry. Without `?collection=`, the home page SHALL show the collection chosen last in this browser, else 「未歸類」. An unknown id SHALL show 「未歸類」. An empty collection SHALL say that a tile can be dragged onto its name.

#### Scenario: Choose a collection
- **WHEN** the user clicks 「2026公投」
- **THEN** the address is `/?collection=<id>`, the heading is 「2026公投」 and only its tiles are shown

#### Scenario: Reload
- **WHEN** the user reloads `/?collection=<id>`
- **THEN** the same collection is shown

### Requirement: The user edits the collections on the home page
The collection list SHALL have 「＋ 新增分區」, which opens a text box at the end of the list: Enter adds the collection and shows it, Escape closes the box. A double click on a name SHALL open the same text box in its place to rename it. A delete button on a name SHALL ask in the row, SHALL say how many runs go to 「未歸類」, and SHALL delete only after the user confirms; the page SHALL NOT use a browser dialog. A refused name SHALL keep the text box open and show the reason. Dragging a name onto the upper half of another name SHALL put it before that name, onto the lower half after it, and onto 「未歸類」 last. 「未歸類」 SHALL have no delete button, SHALL NOT open the text box and SHALL NOT be dragged.

#### Scenario: Add
- **WHEN** the user clicks 「＋ 新增分區」, types 「2024總統大選」 and presses Enter
- **THEN** the collection is last before 「未歸類」 and it is shown

#### Scenario: Delete
- **WHEN** the user clicks the delete button of a collection with one run
- **THEN** the row asks 「刪除「…」？1 筆分析會移到未歸類。」 and nothing is deleted until the user confirms

#### Scenario: Order
- **WHEN** the user drags 「2026公投」 onto the upper half of 「2026地方選舉」
- **THEN** 「2026公投」 is before 「2026地方選舉」 and the new order is saved

### Requirement: A tile is moved by dragging it onto a collection
The user SHALL move a run by dragging its tile onto the name of a collection or onto 「未歸類」; this SHALL be the only way to move a run. While a tile is over a name, the name SHALL be marked. After the drop, the tile SHALL leave the shown collection when it is another one, and the numbers of runs SHALL change.

#### Scenario: Move a tile
- **WHEN** the user drags a tile of 「未歸類」 onto 「2026公投」
- **THEN** the tile is no longer shown, 「2026公投」 has one more run and 「未歸類」 one less

### Requirement: The run page links back to its collection
The page of a run SHALL show above the step banner a link with the name of the collection of the run (「未歸類」 when it has none). The link SHALL open the home page with that collection.

#### Scenario: Back to the collection
- **WHEN** the user opens a run of 「2026公投」 and clicks the link 「2026公投」
- **THEN** the home page shows 「2026公投」
