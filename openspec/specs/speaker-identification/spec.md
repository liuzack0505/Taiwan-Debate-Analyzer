# speaker-identification Specification

## Purpose
Find out who the candidates are (by reading the video's title and description, or the opening of the transcript), let the user assign every sentence to the host, a candidate, other or skip by placing turn points on the transcript (with turn starts suggested from the schedule in the video description), and keep that assignment with the run, without any model deciding who speaks.

## Requirements

### Requirement: Structured result
The saved assignment SHALL give, for the whole transcript, an ordered list of turns that together cover every cue exactly once, each stating its number (`state`), its speaker (`host`, `candidate_N` for the Nth candidate, or `other`), the first and last cue it covers with the start and end time of that range, whether it is skipped, and, when it is, a reason.

#### Scenario: Well-formed result
- **WHEN** the assignment is saved
- **THEN** the turns are numbered in order from 1, are contiguous and non-overlapping, and cover the first cue through the last cue

#### Scenario: Times come from the cues
- **WHEN** the turns are derived
- **THEN** each turn's start and end time are taken from the cues it covers

#### Scenario: Trim flag needs a reason
- **WHEN** a turn is skipped by the user
- **THEN** it carries the reason that the user marked it as skipped

### Requirement: Candidates are found automatically
The system SHALL identify the candidates itself by reading the video's title and description when the source is entered, and the user SHALL confirm or edit the list before transcription starts. The speaker step SHALL reuse the confirmed candidates without asking the model again; only when the confirmed list is empty SHALL it try to identify them from the opening of the transcript. When it finds none, the speaker step SHALL still complete with no candidates so that the user can add them.

#### Scenario: Names in the title or description
- **WHEN** the description lists "侯友宜先生", "賴清德先生" and "柯文哲先生"
- **THEN** those three candidates are identified when the URL is entered, before the audio is transcribed

#### Scenario: Names only in the transcript opening
- **WHEN** the confirmed list is empty because the title and description name nobody, and the host introduces the candidates at the start
- **THEN** the speaker step identifies the candidates from the opening of the transcript

#### Scenario: No candidates found
- **WHEN** neither source names a candidate
- **THEN** the speaker step completes with no candidates and the page tells the user to add them

#### Scenario: No invented names
- **WHEN** the model proposes a candidate whose name is not in the text it was read from
- **THEN** that candidate is discarded

#### Scenario: Honorifics and numbers
- **WHEN** the text says "侯友宜先生" and gives no ballot number
- **THEN** the candidate is "侯友宜" with no number, and ballot numbers are used only when the text states them

#### Scenario: Candidates are shown
- **WHEN** the candidates have been identified
- **THEN** the page lists them, each with a color badge, and uses the same colors for their turns

#### Scenario: Confirmed list is reused
- **WHEN** the user confirmed a candidate list before transcription
- **THEN** the speaker step uses exactly that list, with the user's edits, and makes no model call to find candidates

### Requirement: Progress while it runs
While the candidates are being found, the system SHALL show that this is running and for how long. Leaving the page or starting another load SHALL NOT cancel the search on the server; the page SHALL ignore a result that belongs to a load it has left, and a result for a run SHALL still be saved to that run.

#### Scenario: Long run
- **WHEN** the candidates are being found
- **THEN** the page shows the stage and the elapsed time

#### Scenario: Another load started during the search
- **WHEN** the user starts another load while the candidates for the first one are being found
- **THEN** the first search finishes on the server, its result does not appear in the new load, and if it belongs to a run it is saved to that run

### Requirement: Configuration and missing key
The system SHALL use one model on OpenRouter, set through the environment variable `OPENROUTER_MODEL`, for finding the candidates, for the turn model and for the policy summary. The default model SHALL be Claude Haiku 5.5 (`anthropic/claude-haiku-5.5`). There SHALL be no separate setting for the turn model or the summary. A missing key SHALL NOT block the speaker step or the analysis.

#### Scenario: No key
- **WHEN** a transcript is loaded and no API key is configured
- **THEN** no candidates are found automatically, the user adds them by hand, and the assignment and analysis work normally

#### Scenario: Built-in sample
- **WHEN** the user loads the built-in sample
- **THEN** its stored candidates and speaker labels are used and no key is needed

#### Scenario: Default model
- **WHEN** a key is configured and `OPENROUTER_MODEL` is not set
- **THEN** the candidates, the speaker suggestions and the summary are made with Claude Haiku 5.5, and the settings report that model

#### Scenario: One change applies to all three
- **WHEN** `OPENROUTER_MODEL` names another OpenRouter model
- **THEN** finding the candidates, the speaker suggestions and the summary all use that model

### Requirement: Speakers are assigned by turn points
The system SHALL let the user assign speakers by placing turn points on sentences, and SHALL NOT call any model to assign speakers. Before any turn point every cue SHALL belong to the host. A turn point SHALL give the chosen speaker (the host, an identified candidate, other, or skip) to its sentence and to every following sentence up to the next turn point, and SHALL leave the sentences before it with the speaker they had. The user SHALL be able to place, change and remove turn points.

#### Scenario: Placing a turn point
- **WHEN** the user places a turn point for candidate Y on sentence 150, inside candidate X's turn 100-199
- **THEN** sentences 100 to 149 stay X and sentences 150 to 199 become Y

#### Scenario: Changing a turn point
- **WHEN** the user changes the speaker of the turn point at sentence 100, which starts X's turn 100-199, to Y
- **THEN** sentences 100 to 199 become Y and the sentences before 100 keep their speaker

#### Scenario: Removing a turn point
- **WHEN** the user removes the turn point at sentence 100
- **THEN** sentences 100 to the next turn point join the turn before it

#### Scenario: Same speaker
- **WHEN** the user chooses the speaker a sentence already has
- **THEN** nothing changes

#### Scenario: A point that changes nothing
- **WHEN** a change would give a turn point the same speaker as the turn before it
- **THEN** the point is dropped and the two turns become one

#### Scenario: No turn points
- **WHEN** the run has no turn points, because the description gave no suggestions and the user placed none
- **THEN** every cue belongs to the host and nothing can be analyzed

#### Scenario: Skipping a stretch
- **WHEN** the user places a turn point with skip
- **THEN** the sentences up to the next turn point stay visible, dimmed, are labeled as skipped, and are not analyzed

### Requirement: Turn points are placed by clicking a sentence
When speakers can be edited, the system SHALL open a speaker list when the user clicks a sentence's text, and choosing a speaker there SHALL place or change the turn point on that sentence. It SHALL NOT show a separate control on every sentence.

#### Scenario: Clicking a sentence
- **WHEN** the user clicks the text of a sentence
- **THEN** a list of the host, the candidates, other and skip opens, with the sentence's current speaker marked

#### Scenario: Choosing a speaker
- **WHEN** the user chooses a speaker in the list
- **THEN** a turn point is placed or changed on that sentence and the list closes

### Requirement: Turn banners remove a turn point or choose who speaks first
Every turn that begins at a turn point SHALL have a banner the user can click to remove that turn point, and the banner SHALL say so. The banner of the first turn, which begins at the start of the transcript, SHALL instead open the speaker list so the user can choose who speaks first.

#### Scenario: Removing a turn point
- **WHEN** the user clicks the banner of a turn that begins at a turn point
- **THEN** that turn point is removed and the turn joins the turn before it

#### Scenario: First turn
- **WHEN** the user clicks the banner of the first turn
- **THEN** the speaker list opens for the start of the transcript, and the chosen speaker holds until the next turn point; choosing the host again puts everything back to the default

#### Scenario: Someone other than the host opens
- **WHEN** the user chooses a candidate in the list of the first banner
- **THEN** a turn point for that candidate is placed on the first sentence, and the banner of the first turn still opens the list

### Requirement: A turn point can be moved by dragging its banner
The user SHALL be able to drag the banner of a turn that begins at a turn point and drop it on a sentence, which moves the turn point to that sentence and keeps its speaker. The turn point SHALL only be movable between the turn point before it (or the start of the transcript) and the turn point after it (or the end), so that no turn disappears or changes order. The banner of the first turn SHALL NOT be draggable. A moved turn point SHALL no longer count as suggested.

#### Scenario: Moving a turn point earlier
- **WHEN** the turns are host 0-99, candidate X 100-199, host 200-299 and the user drops X's banner on sentence 90
- **THEN** X's turn is 90-199 and the host's first turn is 0-89

#### Scenario: Moving a turn point later
- **WHEN** the same turns are shown and the user drops X's banner on sentence 150
- **THEN** X's turn is 150-199 and the host's first turn is 0-149

#### Scenario: Dropping outside the allowed range
- **WHEN** the user drops X's banner on sentence 250, which is after the next turn point
- **THEN** nothing changes

#### Scenario: Only valid targets are offered
- **WHEN** the user drags a banner over sentences
- **THEN** only the sentences inside the allowed range are highlighted as drop targets

#### Scenario: First banner
- **WHEN** the user tries to drag the banner of the first turn
- **THEN** it cannot be dragged

### Requirement: Candidates can be added and corrected by the user
The system SHALL let the user add a candidate with a name and an optional ballot number, rename a candidate, change its number, and remove it, so that every turn can be given to someone. Removing a candidate SHALL give its turns to the host. The user SHALL do this on the candidate card of the video source step, as soon as the run has its transcript; the speaker segmentation step SHALL show the candidates but SHALL NOT edit them.

#### Scenario: Discovery found nobody
- **WHEN** no candidate was found automatically
- **THEN** the user can add the candidates by hand and the speaker step can be completed

#### Scenario: Removing a candidate
- **WHEN** the user removes a candidate who has marked turns
- **THEN** those turns belong to the host

#### Scenario: Speaker step shows, not edits
- **WHEN** the speaker segmentation step is open
- **THEN** the candidates are shown as plain chips with their speaking time, with no control to add, rename or remove a candidate

### Requirement: Skipped stretches are shown and not analyzed
The system SHALL let the user mark stretches such as advertisements, music or off-topic parts as skipped, SHALL NOT delete any cue because of it, SHALL show the skipped stretches to the user, and SHALL leave them out of the analysis.

#### Scenario: Advertisement after the event
- **WHEN** the user marks the final advertisement as skipped
- **THEN** its cues stay in the transcript, appear dimmed, and the page reports how much time was skipped

#### Scenario: Skipped content is not analyzed
- **WHEN** the user runs the analysis
- **THEN** sentences inside skipped turns are not sent for classification

#### Scenario: Nothing skipped
- **WHEN** no turn is skipped
- **THEN** the page shows no skip notice and every candidate cue is analyzed

### Requirement: Title and description are used to find candidates
For YouTube sources, the system SHALL use the video's title and description as context for finding candidates and, through the turn model, for suggesting speakers and turn types. It SHALL NOT send them anywhere for any other purpose.

#### Scenario: Description present
- **WHEN** the description lists the candidates
- **THEN** they are identified from it

#### Scenario: Non-YouTube source
- **WHEN** the transcript was pasted or is the built-in sample
- **THEN** no title or description is used

### Requirement: Model output and marks are validated
The system SHALL reject model output for the candidate identification that is not usable, retry a limited number of times (including after rate-limit responses), and then complete with no candidates rather than apply an invalid result. It SHALL reject marks that are out of range, unsorted, duplicated or that name an unknown speaker.

#### Scenario: Malformed response
- **WHEN** the model returns invalid output on every attempt
- **THEN** no candidates are applied and the user can add them by hand

#### Scenario: Invalid marks
- **WHEN** a save contains a mark whose cue is out of range or whose speaker is unknown
- **THEN** the save is rejected and the saved assignment is unchanged

#### Scenario: Rate limited
- **WHEN** the service answers with a rate-limit error
- **THEN** the system waits and retries before giving up

### Requirement: Candidates can be found again for an existing run
The system SHALL let the user ask, from the candidate card of the video source step of a run, to find the candidates and the suggested turn points again. It SHALL read the video's title and description again (YouTube sources) and run the same discovery as at the first load, then merge the result into the run's saved assignment without removing anything the user made.

#### Scenario: Key set after the run was loaded
- **WHEN** a run was loaded with no key configured, so it has no candidates, and the user asks again after the key is configured
- **THEN** the candidates found are added to the run and the suggested turn points from the description appear, as at a first load

#### Scenario: User's candidates and marks are kept
- **WHEN** the run already has candidates the user added or edited and turn marks the user placed
- **THEN** all of them are kept unchanged, a found candidate whose name matches an existing one is not added again, and new names are added after the existing candidates

#### Scenario: Suggestions are refreshed
- **WHEN** the description now yields suggestions
- **THEN** earlier suggested marks are replaced by the new ones, the user's own marks stay, and a suggestion on a cue the user marked is dropped

#### Scenario: Candidate limit
- **WHEN** adding the found candidates would exceed the limit of candidates per run
- **THEN** only as many as fit are added and the user is told that some were not added

### Requirement: Finding again reports why nothing changed
When finding again cannot add anything, the system SHALL leave the run exactly as it was and SHALL tell the user why. It SHALL refuse when no key is configured, saying how to configure it, and SHALL refuse while an analysis of the run is running.

#### Scenario: No key configured
- **WHEN** the user asks to find the candidates again and no key is configured
- **THEN** the run is unchanged and the message says the key must be set in the environment file and the server restarted

#### Scenario: Nobody found or the service fails
- **WHEN** discovery finds no candidate or the model service cannot be reached
- **THEN** the run is unchanged and the page shows the reason

#### Scenario: Analysis running
- **WHEN** an analysis of the run is running
- **THEN** the request is refused and nothing changes

#### Scenario: Nothing new
- **WHEN** discovery finds only candidates the run already has and the suggestions are the same
- **THEN** the page says that nothing new was found and a finished analysis is kept

### Requirement: Finding again follows the rules for changing the assignment
When finding again changes the candidates or the marks of a run that has a finished analysis, the page SHALL first ask for the same confirmation as for any other change of the assignment, and the analysis SHALL be discarded only after the user confirms. Finding again SHALL NOT change a run whose assignment cannot be edited, such as the built-in sample.

#### Scenario: Run with an analysis
- **WHEN** the user asks to find the candidates again on a run with a finished analysis
- **THEN** the page asks for confirmation first, and on confirmation the changes are saved and the analysis is discarded only if the assignment changed

#### Scenario: Built-in sample
- **WHEN** the run is the built-in sample
- **THEN** the button is not offered

### Requirement: Suggested turn points are ordinary turn points with a tag
The suggestions SHALL be the initial marks of a run that has none and SHALL be shown in the transcript as ordinary turn points with a "suggested" tag. The user SHALL remove or move a suggested turn point like any other; moving it or changing its speaker SHALL make it an ordinary turn point. The user SHALL be able to ask for suggestions again at any time. A suggestion SHALL never replace a mark the user made. The step SHALL NOT have a separate panel for confirming or clearing all suggestions.

#### Scenario: Suggested points are in the transcript
- **WHEN** a run starts with suggestions from the description
- **THEN** each suggested turn point is in the transcript with the suggested tag and can be removed or moved by the user

#### Scenario: Moving a suggestion
- **WHEN** the user moves a suggested turn point or changes who it gives the turn to
- **THEN** it is an ordinary turn point without the suggested tag

#### Scenario: Asking again
- **WHEN** the user asks for suggestions again on a run that has marks
- **THEN** old suggested marks are replaced by new ones, the user's own marks are kept, and a suggestion on a cue that has a user mark is dropped

#### Scenario: User marks are never replaced
- **WHEN** a suggestion and a user mark fall on the same cue
- **THEN** the user's mark stays

### Requirement: Turn starts are suggested from voice changes
When the transcript has voice segments, the system SHALL make a turn point at each change of voice inside an audio piece and at each piece border, on the cue whose start is closest to the time of the change. A segment shorter than one second or with fewer than three characters SHALL NOT make a change. After the speakers are named, a turn point whose speaker is the same as the speaker before it SHALL be removed.

#### Scenario: Voice change inside a piece
- **WHEN** voice 0 ends at 22.6 s and voice 1 starts at 23.8 s in the same piece
- **THEN** a suggested turn point is placed on the cue closest to 23.8 s

#### Scenario: Filler
- **WHEN** a candidate's closing has a 「嗯，」 segment with another voice label in the middle
- **THEN** no turn point is suggested before or after it

#### Scenario: Same speaker across a piece border
- **WHEN** the last voice of a piece and the first voice of the next piece are both named 沈伯洋
- **THEN** no turn point is suggested at the border

#### Scenario: No voice segments
- **WHEN** the transcript has no voice segments
- **THEN** no turn point is suggested and the user places them by hand

### Requirement: Suggested speakers and turn types come from the turn model
The system SHALL send the text of the voice turns, with their times, pieces and voice labels, the candidates, the moderator and the video description, to the turn model (the model set by `OPENROUTER_MODEL`, Claude Haiku 5.5 by default). For each voice turn the model SHALL give a speaker (a candidate, the host or other) and a turn type (statement, question round or cross-examination). This SHALL happen when the speaker step makes its first suggestions and when the user asks for suggestions again.

#### Scenario: Handover names the next speaker
- **WHEN** the host says 「好，接下來請沈伯洋先生回答，時間一分半，請開始。」 and another voice speaks next
- **THEN** the model can name that voice 沈伯洋 and the handing voice the host

#### Scenario: Two hosts
- **WHEN** the model names two neighbouring voices both as the host
- **THEN** no turn point is suggested between them

#### Scenario: Speaker continues into the next piece
- **WHEN** the model names the last voice of a piece and the first voice of the next piece as the same candidate
- **THEN** no turn point is suggested at the border

#### Scenario: No key
- **WHEN** no API key is set, or the app runs in mock mode
- **THEN** no request is sent and every voice turn point has no known speaker

#### Scenario: Answer that cannot be used
- **WHEN** the model's answer for a voice turn is missing or names no known speaker
- **THEN** that turn point has no known speaker and the user chooses it

#### Scenario: Description as context
- **WHEN** the video description has a schedule of who speaks when
- **THEN** it is part of what the model reads, and it makes no suggestion by itself

### Requirement: A voice the model cannot name needs the user's choice
A suggested turn point whose voice the model does not name SHALL be marked as having no known speaker. The page SHALL show these turn points so the user can find them, and the user SHALL choose their speaker like any other. The unit step, which comes next, SHALL NOT start while such a turn point remains.

#### Scenario: Media asker
- **WHEN** the model does not name a media asker's voice
- **THEN** the turn point is marked as having no known speaker and the page asks the user to choose one

#### Scenario: Choosing the speaker
- **WHEN** the user chooses a speaker for that turn point
- **THEN** it becomes an ordinary turn point with that speaker

#### Scenario: Next step waits
- **WHEN** the user tries to start the unit step while a turn point has no known speaker
- **THEN** the unit step does not start and the page says how many turn points still need a speaker

### Requirement: The turn points are saved as they are made
The system SHALL save the marks and candidates with the run when they change, in a form from which every cue's speaker and the list of turns (speaker, first and last cue, start and end time taken from the cues, and whether it is skipped) can be derived. Changing the marks of a run that has an analysis SHALL discard that analysis, after the user has been asked to confirm; the confirmation SHALL be on the screen wherever the user has scrolled to, so that the user cannot miss it.

#### Scenario: Save after a mark
- **WHEN** the user marks a turn start
- **THEN** the page shows that the assignment was saved, and reopening the run shows the same turns

#### Scenario: Changing a run with an analysis
- **WHEN** the user changes a mark of a run whose analysis is done
- **THEN** the page asks for confirmation in a bar fixed at the bottom of the window, also when the banner clicked is far from the top of the page, and after the user confirms, the analysis result is discarded and the analysis step is pending

#### Scenario: Declined
- **WHEN** the user declines the confirmation
- **THEN** the mark is not changed and the analysis is kept

### Requirement: Two candidates in a row are a reminder
Two turns that follow each other, neither is skipped, and both are by candidates who are not the same person, SHALL be a reminder, unless at least one of the two turns is in a cross-examination section. A turn that is not classified counts as a normal section. A host turn followed by a media-person turn, or the other way round, SHALL NOT be a reminder.

#### Scenario: Two candidates speak in a row
- **WHEN** the turns are the host, candidate 1, candidate 2, the host, and the turn of candidate 2 is not classified
- **THEN** the pair of candidate 1 and candidate 2 is a reminder

#### Scenario: Turns alternate
- **WHEN** the turns are the host and a candidate in turn, with a media person introduced by the host
- **THEN** there is no reminder

#### Scenario: A cross-examination
- **WHEN** the turn of candidate 2 is classified as 交叉詰問
- **THEN** the pair is not a reminder, and it is a reminder again when the kind is cleared

#### Scenario: A skipped turn between
- **WHEN** a skipped turn is between the turns of two candidates
- **THEN** the pair is not a reminder

### Requirement: The reminders are listed in step 2
Step 2 SHALL list the reminders. Each row SHALL show the time of the second turn, the names of the two candidates, the section kind of the second turn (or that it is not classified), the end of the first turn and the start of the second turn. Each row SHALL have 「看這裡」, which goes to the second turn in the video and the transcript, and 「沒問題」, which hides the row until the page is loaded again.

#### Scenario: One reminder
- **WHEN** the pair of candidate 1 and candidate 2 is a reminder and the turn of candidate 2 is not classified
- **THEN** the list says 「1 處發言順序可能有誤」 and has one row 「林志明 → 陳美玲（沒分類）」

#### Scenario: Look at it
- **WHEN** the user clicks 「看這裡」 in a row
- **THEN** the video goes to that turn, and the transcript scrolls to its first sentence and gives it the focus

#### Scenario: No problem
- **WHEN** the user clicks 「沒問題」 in a row
- **THEN** the row disappears, nothing is saved, and the row is listed again after the page is loaded again

### Requirement: A reminder is tagged in the transcript
The banner of the second turn of a reminder SHALL show the tag 「請檢查」 while its row is listed.

#### Scenario: The tag follows the row
- **WHEN** the turn of candidate 2 is a reminder, and then the user clicks 「沒問題」 in its row
- **THEN** the banner has the tag first, and has no tag after the click

### Requirement: The reminders follow the edits and never block
The list SHALL be calculated from the current turns and section kinds, so that it changes when the user changes a turn point, a speaker or a section kind. It SHALL be shown only when the speakers of the run can be edited and the speaker model is not running. It SHALL NOT disable any button, and SHALL NOT change the turn points or the sections.

#### Scenario: The next step stays open
- **WHEN** the list has rows and every turn point has a speaker
- **THEN** 「下一步」 is enabled

#### Scenario: A run that cannot be edited
- **WHEN** the user opens the built-in sample
- **THEN** no list is shown

#### Scenario: A kind is changed
- **WHEN** the user classifies the turn of the second candidate as 交叉詰問
- **THEN** the row and the tag disappear, and they come back when the kind is cleared
