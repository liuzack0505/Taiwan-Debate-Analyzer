# analysis-runs Specification

## Purpose
Record every analysis as a UUID-named run on the local filesystem with a result and a state for each of its four steps (transcript, speakers, analysis, policy summary), list the runs, and let the user reopen a run or continue it from a failed or unfinished step.

## Requirements

### Requirement: Each analysis is a run with its own folder
The system SHALL create a new run, identified by a UUID, whenever the user loads a transcript from a YouTube URL (with or without a reference transcript) or the built-in sample, and SHALL store everything about that run in its own folder named by that UUID in the `runs` folder of the project's `data` directory (`data/runs/<uuid>/`). A run folder SHALL NOT move when the collection of the run changes. A run made from pasted text before this source form existed SHALL still be listed and opened.

#### Scenario: New run per load
- **WHEN** the user loads a transcript
- **THEN** a folder `data/runs/<uuid>/` exists for it, with a UUID not used by any other run

#### Scenario: Repeating a step keeps the run
- **WHEN** the user re-splits the speakers or re-runs the analysis of an open run
- **THEN** the same run folder is updated instead of a new run being created

#### Scenario: Reference transcript is kept
- **WHEN** the user loads a video with a reference transcript
- **THEN** the run folder records that a reference was used, and reopening the run does not need the reference again

### Requirement: Five recorded steps
A run SHALL have five steps: fetching the transcript, assigning speakers, splitting the turns into units, the Jev category analysis, and the policy summary. Each step's result SHALL be written to the run folder when the step finishes, except the unit step, whose result is also written after every batch of turns, the analysis step, whose partial result is also written after every batch, the summary step, whose result is written after every candidate, and the speaker step, whose result is written again whenever the user changes the assignment. Each step SHALL have a recorded state of pending, running, done or failed, with start and finish times and, for a failed step, the error message. The unit step and the summary step SHALL stay pending until the user starts them.

#### Scenario: Transcript step result saved
- **WHEN** a transcript has been fetched
- **THEN** the run folder contains the cues and source information, and the transcript step is done

#### Scenario: Speaker step result saved
- **WHEN** the candidates have been found or the user changes the assignment
- **THEN** the run folder contains the candidates, the user's turn-start marks and the speaker labels derived from them, and the speaker step is done

#### Scenario: Unit step result saved
- **WHEN** every turn has been split into units
- **THEN** the run folder contains the units of every turn, with the model used and the turns that used the fallback, and the unit step is done

#### Scenario: Analysis step result saved
- **WHEN** the Jev analysis finishes
- **THEN** the run folder contains the labels, the link of each unit, the discussion points, manual overrides, and the model, token and model cost information, and the analysis step is done

#### Scenario: Summary step result saved
- **WHEN** the policy summary finishes for every candidate
- **THEN** the run folder contains each candidate's directions, ideas and the sentences they were made from, and the summary step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

### Requirement: Later steps are reset when an earlier one is redone
When a step is completed again, the system SHALL discard the saved result of every later step of that run and mark those steps pending. Saving a changed speaker assignment completes the speaker step again; for the unit step it SHALL discard only the units of the turns that changed, and the unit step SHALL be done only when every turn still has units. A speaker save that changes only the kinds of the turns (the speakers of every cue, the turns and the candidates stay the same) SHALL NOT complete the speaker step again: the unit step, the analysis and the summary SHALL keep their results and states. An analysis that classifies no unit (it only does the reply passes again) SHALL NOT discard the summary. A restart of the analysis SHALL discard the summary when it starts. The summary is the last step, so redoing any other earlier step discards it.

#### Scenario: Re-split
- **WHEN** the user changes the speaker marks of a run with a finished analysis
- **THEN** the analysis result is removed, the analysis step is pending, and only the changed turns lose their units

#### Scenario: Only a kind changed
- **WHEN** the user changes the kind of one turn from statement to cross-examination in a run with a finished analysis and a summary
- **THEN** the unit step, the analysis and the summary stay done with their results, and the analysis keeps every label

#### Scenario: Summary discarded
- **WHEN** the analysis of a run with a finished summary is restarted
- **THEN** the summary result is removed and the summary step is pending

#### Scenario: Units split again
- **WHEN** the unit step is completed again after a speaker change
- **THEN** the analysis and the summary results are removed and those steps are pending

### Requirement: Interrupted steps
When the server starts, any step still recorded as running SHALL be marked failed with an interruption message.

#### Scenario: Server killed mid-split
- **WHEN** the server is restarted after being stopped while the candidates were being found
- **THEN** that run's speaker step shows failed (interrupted) and can be started again

### Requirement: Run list with current states
The home page SHALL show the recorded runs as tiles, newest first, each with its source or title, creation time and the current state of its five steps: video source, speaker segmentation, unit splitting, sentence classification and policy summary. The state of a step that is running in the open run SHALL be visible in the step banner while it runs.

#### Scenario: Viewing past runs
- **WHEN** the user opens the home page
- **THEN** every recorded run is listed as a tile with its step states

#### Scenario: Live state
- **WHEN** a step of the open run is running, finishes or fails
- **THEN** the displayed state of that step in the step banner changes accordingly without a page reload

### Requirement: Reopen and resume
The user SHALL be able to open any recorded run to see its saved results, and for a run whose next step is pending or failed, to continue from that step without repeating the steps that are done. Each run SHALL have its own address, `/runs/<id>`: opening a run SHALL show that address, and loading that address SHALL open the run. A run that is opened without a chosen step SHALL show the view of its first step that is not done, with the control that continues from it, or the view of the last step when all are done.

#### Scenario: Reopen a finished run
- **WHEN** the user opens a run whose transcript, speaker and analysis steps are done, with or without a summary
- **THEN** the transcript, speakers, any saved corrections, the analysis results and any saved summary are shown as they were saved, without any model or network call

#### Scenario: Resume after failed split
- **WHEN** the user opens a run whose transcript step is done and speaker step failed
- **THEN** the speaker segmentation view shows a control that continues from the speaker step using the saved transcript and the transcript is not fetched again

#### Scenario: Open a run from its address
- **WHEN** the user loads `/runs/<id>` for a recorded run, or reloads the browser while that run is open
- **THEN** that run opens as if it were chosen from the home page

#### Scenario: Opening a run changes the address
- **WHEN** the user opens a run from a tile on the home page, or a new run is created
- **THEN** the browser address becomes `/runs/<id>` for that run, and the browser back button returns to the previous address

#### Scenario: Unknown or malformed run address
- **WHEN** the user loads `/runs/<id>` with an id that is not a UUID or is not recorded
- **THEN** the page says that the analysis was not found and links to the home page

#### Scenario: Next step is the summary
- **WHEN** the user opens a run whose analysis is done and whose summary step is pending
- **THEN** the policy summary view is shown, which offers to make the summary, and the user can open sentence classification from the banner to see the results

### Requirement: Safe storage
The system SHALL accept only well-formed UUIDs as run identifiers, SHALL NOT read or write outside the data directory, SHALL write each file atomically so a crash cannot leave a half-written result, and SHALL skip, rather than fail on, a run folder whose files are unreadable.

#### Scenario: Path traversal attempt
- **WHEN** a request names a run id such as `../server.js`
- **THEN** it is rejected and no file outside `data/` is touched

#### Scenario: Corrupt run
- **WHEN** one run's `run.json` is not valid JSON
- **THEN** the run list still loads and omits or flags that run

### Requirement: Recorded data stays local
The `data` directory SHALL be excluded from version control.

#### Scenario: Ignored by git
- **WHEN** runs exist under `data/`
- **THEN** git does not list them as untracked files

### Requirement: The analysis is a server job independent of the browser
The system SHALL run the Jev analysis of a run on the server as a job started by a request and then continued without that request. The job SHALL use the transcript and speaker result saved in the run. Closing the page, reloading it, opening another run, loading a transcript or starting a speaker split in the page SHALL NOT stop, change or cancel a running analysis. The page SHALL only start, cancel and read the analysis.

#### Scenario: Tab closed during analysis
- **WHEN** the browser tab is closed while an analysis is running
- **THEN** the analysis keeps running on the server and finishes and saves its result

#### Scenario: Another run is opened during analysis
- **WHEN** the user opens a different run while an analysis is running
- **THEN** the analysis keeps running, the other run is not changed, and opening the first run again shows its current progress

#### Scenario: Analysis from saved data
- **WHEN** the user starts the analysis of a run whose transcript and speaker steps are done
- **THEN** the server builds the sentences from the saved data, classifies the candidate sentences, saves the result in the run and records the step as done

### Requirement: Progress is visible from any page load
While an analysis runs, the server SHALL keep its phase and how many sentences are classified of how many in memory and report them without reading or rewriting the run's files. The page SHALL show this progress by polling that report for the open run, SHALL stop polling when the open run changes, and SHALL load the full run only when the step is no longer running or when a run is opened. Progress is not saved to disk.

#### Scenario: Live progress
- **WHEN** an analysis is running for the open run
- **THEN** the page shows the classified count and updates it without a reload

#### Scenario: Reopen while running
- **WHEN** the user opens a run whose analysis is running
- **THEN** the page shows the live progress, not the start button

#### Scenario: Polling does not touch the files
- **WHEN** the page polls the progress of a running analysis
- **THEN** the server answers from memory and does not open the run's record, transcript, speaker or analysis files

#### Scenario: Analysis finishes while the page is polling
- **WHEN** the step finishes or fails between two polls
- **THEN** the next poll reports that it is no longer running, the page loads the full run, and the saved result or the failure is shown

#### Scenario: Saved batches are not lost to polling
- **WHEN** the page polls during an analysis that saves after every batch
- **THEN** every batch is saved and the analysis step does not fail because of the polling

#### Scenario: Server restarted during analysis
- **WHEN** the server is restarted while a step is running
- **THEN** the in-memory progress is gone, the step is shown as failed (interrupted) as before, and the saved partial labels are kept

### Requirement: Partial labels are kept
The server SHALL save the labels after every batch, so that an analysis that is cancelled, fails, or is interrupted by a server stop keeps every label saved so far and records its step as failed with the reason and the labelled and expected counts. The saved partial labels SHALL be shown in the results view with a notice that the analysis is not complete.

#### Scenario: Server killed during analysis
- **WHEN** the server is restarted after being stopped during an analysis
- **THEN** that run's analysis step shows failed (interrupted), the labels of the finished batches are still saved, and the user can continue or restart

#### Scenario: Jev error mid-way
- **WHEN** a batch fails after earlier batches were saved
- **THEN** the step is recorded as failed with the error and the earlier labels are kept

#### Scenario: Partial results shown
- **WHEN** the user opens a run with a failed analysis that has partial labels
- **THEN** the results view shows those labels with a notice of how many sentences are still not analyzed

### Requirement: Cancel a running analysis
The user SHALL be able to cancel a running analysis. The server SHALL stop it after the current Jev calls and keep the partial labels.

#### Scenario: Cancel
- **WHEN** the user cancels a running analysis
- **THEN** the analysis stops, the step is recorded as failed (cancelled) and the saved labels remain

### Requirement: Continue or restart a failed analysis
For a run whose analysis step is failed with partial labels, the user SHALL be able to continue, which classifies only the candidate sentences that have no label, or to restart, which discards the partial labels and classifies all sentences from the first batch. Continue SHALL be refused when the saved labels no longer match the saved transcript and speakers.

#### Scenario: Continue
- **WHEN** the user continues a failed analysis that has labels for 560 of 703 candidate sentences
- **THEN** only the 143 sentences without a label are classified, the links are made for all labels, and the step is done when all 703 have a label

#### Scenario: Restart
- **WHEN** the user restarts a failed analysis that has partial labels
- **THEN** the partial labels are discarded and all candidate sentences are classified again

#### Scenario: Continue refused
- **WHEN** the saved transcript or speakers differ from those the partial labels were made for
- **THEN** continue is refused and the user can only restart

### Requirement: Analysis is done only when complete
The system SHALL record the analysis step as done only when every candidate sentence of the run has a label.

#### Scenario: Complete analysis
- **WHEN** every candidate sentence has a label at the end
- **THEN** the links are made, the result is saved and the analysis step is done

#### Scenario: Missing labels
- **WHEN** the job ends with fewer labels than candidate sentences
- **THEN** the step is failed with the labelled and expected counts and the partial labels are kept

### Requirement: One running step per run
A run SHALL have at most one running step. While a step of a run runs, the system SHALL refuse with an error any request that starts, finishes or saves a step of that run, SHALL name the running step in the error, and SHALL leave the running step and its saved results unchanged. The running step's own work and the user's label corrections SHALL still be saved.

#### Scenario: Second start refused
- **WHEN** a second analysis is requested for a run whose analysis step is running
- **THEN** the request is refused with an error and the first analysis continues

#### Scenario: Speaker save refused during the analysis
- **WHEN** the user saves changed speaker marks of a run whose analysis step is running
- **THEN** the request is refused with an error that names the analysis step, the analysis continues, and its saved labels are not removed

#### Scenario: Speaker suggestion refused during another step
- **WHEN** the user asks for new speaker suggestions for a run whose unit step or analysis step is running
- **THEN** the request is refused before any request is sent to the language model

#### Scenario: Analysis refused while the units are split
- **WHEN** the user continues an analysis, or asks for the reply passes again, while the unit step of the run is running
- **THEN** the request is refused with an error that names the unit step and the unit step continues

#### Scenario: Transcript edit refused during a later step
- **WHEN** the user saves a changed transcript of a run whose unit step, analysis step or summary step is running
- **THEN** the request is refused with an error and the running step continues

#### Scenario: Corrections accepted during the analysis
- **WHEN** the user corrects the category of a unit while the analysis of that run runs
- **THEN** the correction is saved and is still in the result when the analysis finishes

#### Scenario: Other runs are not affected
- **WHEN** a step of one run is running
- **THEN** the user can start, save or finish any step of another run

### Requirement: Saving a run file survives concurrent reads
The system SHALL save a run's files (record, transcript, speakers, analysis) successfully even when the same file is being read at that moment by another program, on every supported operating system. A reader SHALL always see either the previous complete file or the new complete file, never a partial one. If the file stays locked for longer than a short wait, the save SHALL fail with the underlying error.

#### Scenario: Save while the file is being read
- **WHEN** a step saves its file while repeated reads of the same file are in progress
- **THEN** the save completes, and every read returns valid, complete JSON

#### Scenario: Lock that does not clear
- **WHEN** the target file stays locked beyond the wait
- **THEN** the save fails with the original error message and the previous file is left unchanged

### Requirement: The transcription is a server job independent of the browser
The system SHALL run the transcription of a run on the server as a job, like the analysis. Starting it SHALL create the run and answer at once with the run id; the job SHALL then continue without that request. The page SHALL only start, cancel and read the transcription. Only one transcription SHALL run per run at a time.

#### Scenario: Start answers at once
- **WHEN** the user starts a transcription
- **THEN** the server answers with the new run id before any audio is downloaded, and the run's transcript step is running

#### Scenario: Tab closed during transcription
- **WHEN** the browser tab is closed while a transcription is running
- **THEN** the transcription finishes on the server and saves the transcript, and the transcript step becomes done

#### Scenario: Started twice
- **WHEN** a transcription is started for a run whose transcript step is running
- **THEN** the request is refused with 409 and the running transcription is not changed

### Requirement: Transcription progress is read from the server
While a transcription runs, the server SHALL keep its phase (audio download, chunks, alignment) and counts in memory and report them through the same progress report as the analysis. The page SHALL show it by polling and SHALL load the run when the step is no longer running.

#### Scenario: Reopen during transcription
- **WHEN** the user opens a run whose transcript step is running
- **THEN** the page shows the transcription phase and the chunks done of the total, and shows the transcript when the step is done

### Requirement: Cancel a running transcription
The user SHALL be able to cancel a running transcription. The server SHALL send no further request to the speech service after the cancel and SHALL record the step as failed with "已取消".

#### Scenario: Cancel
- **WHEN** the user cancels while the audio chunks are being transcribed
- **THEN** no further chunk is sent, the transcript step is failed "已取消", and it can be started again

### Requirement: A run can be deleted
The system SHALL delete a run when the user asks for it. When the delete ends, these things SHALL be true:
- No job of the run is running. This includes transcription, speaker suggestion, unit splitting, analysis and policy summary.
- The run is not published. Its bundle and its index entry are removed from the examples folder.
- The run is in no collection.
- The folder `data/runs/<id>/` is gone, with all its files.

The system SHALL delete a run that cannot be read. It SHALL accept only a well-formed UUID and SHALL NOT remove anything outside the data directory. When the run does not exist, the system SHALL answer that the run was not found.

A job that stops because of the delete SHALL NOT write to the run again, SHALL NOT create its folder again and SHALL NOT log an error. After the delete, the run SHALL not be in the run list, and opening `/runs/<id>` SHALL show that the run was not found.

#### Scenario: Delete a finished run
- **WHEN** the user deletes a run whose steps are all done
- **THEN** `data/runs/<id>/` is gone and the run list does not include the run

#### Scenario: Delete a published run
- **WHEN** the user deletes a run that is published
- **THEN** its bundle and its index entry are gone from the examples folder, and its folder is gone from `data/runs/`

#### Scenario: Delete a running run
- **WHEN** the analysis of a run is running and the user deletes the run
- **THEN** the analysis stops, the folder is gone, and the folder does not come back when the stopped job ends

#### Scenario: Delete an unreadable run
- **WHEN** the run folder has a broken `run.json` and the user deletes the run
- **THEN** the folder is gone

#### Scenario: Bad or unknown id
- **WHEN** a delete asks for an id that is not a UUID, or for a UUID that has no folder
- **THEN** the answer is 400 for the bad id and 404 for the unknown id, and nothing is removed

#### Scenario: Delete a run in a collection
- **WHEN** the user deletes a run that is in the collection 「2026公投」
- **THEN** the collection no longer lists the run

### Requirement: The reply passes can be done again alone
For an analysis whose candidate units all have a label, the user SHALL be able to do only the reply passes again: the exchange pass and the discussion points. The system SHALL keep the units, the labels, the answers that the recheck model chose for the labels, and the user's corrections of labels, SHALL send no request to Jev, and SHALL use the current models and pipeline settings for the reply passes. It SHALL remove the old reply results when it starts.

#### Scenario: Only the reply passes
- **WHEN** the user does the reply passes again on a done analysis with 350 labels and a corrected category
- **THEN** no request is sent to Jev, the 350 labels and the correction stay, and the links and the points are made again

#### Scenario: The rechecked labels stay
- **WHEN** the user does the reply passes again on an analysis whose labels were rechecked
- **THEN** the labels keep the values that the recheck model chose, and the labels are not asked again

### Requirement: Redoing the reply passes is refused when the labels cannot be kept
The system SHALL refuse to do only the reply passes while the analysis or a later step of the run runs, when the units of the current transcript and speakers differ from the units of the labels, and when a candidate unit has no label.

#### Scenario: Refused while running
- **WHEN** the analysis of the run is running and the user asks for the reply passes again
- **THEN** the request is refused and the running analysis continues

#### Scenario: Labels missing
- **WHEN** the classification stopped before every unit had a label
- **THEN** the request is refused and the user continues the analysis instead

### Requirement: Redoing the reply passes can be cancelled and continued
The user SHALL be able to cancel the reply passes. A cancelled or failed run SHALL continue with continue, which does only the reply parts that are missing. A continued analysis SHALL send the discussion point request only when no list of points is saved. A change of the section kinds SHALL NOT make a continued analysis do a saved reply part again.

#### Scenario: Cancel and continue
- **WHEN** the user cancels it in the exchange pass and then continues
- **THEN** the step is failed with the labels and the saved links kept, and the continued job sends no classification request and does not send the turns that have links again

#### Scenario: Continue after a kind change
- **WHEN** the reply passes were cancelled, the user then changed the kind of a turn, and continues
- **THEN** the saved links are kept and only the missing parts are done

#### Scenario: Cancel in the point pass
- **WHEN** the user cancels the analysis while the discussion point request runs and then continues
- **THEN** no turn is sent to the exchange model again and the point request is sent again

### Requirement: Manual corrections do not replace the analysis and unknown fields are refused
The system SHALL save the user's manual corrections through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction SHALL cover the category, topic, target or defense method of a unit. A correction that equals the model's value SHALL NOT be kept. A correction with an unknown field or value SHALL be rejected.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a detail
- **WHEN** the user changes the target, the topic or the defense method of a unit
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a link or a judgment
- **WHEN** a request carries a correction for a question and a candidate (a key such as `s12:c1`)
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Correct a point
- **WHEN** a request carries the discussion points of a unit or the title of a point
- **THEN** the request is rejected and the saved points are unchanged

#### Scenario: Value that does not exist
- **WHEN** a request carries a field that the system does not know, such as the removed speech act, parent, follow-up kind, answered value, type of non-reply, discussion points or point title, or a topic, defense method, target or other value that the system does not know
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged

### Requirement: A saved analysis keeps its units
Each saved analysis SHALL record its unit version (version 4) and the grouping of every turn into units. The system SHALL rebuild the units of a saved analysis from that grouping when it is reopened, continued, corrected, summarized or published, so its labels stay on the same text. It SHALL NOT rebuild the units of other versions: an analysis that has no grouping SHALL NOT be continued, and its reply passes SHALL NOT be done again alone.

#### Scenario: Continuing a partial analysis
- **WHEN** the user continues a partial analysis
- **THEN** it rebuilds the units from the saved grouping, keeps every saved label on the same unit, and does not ask for the grouping again

#### Scenario: Analysis without a grouping
- **WHEN** the user continues an analysis whose file has no grouping, or asks to do only its reply passes again
- **THEN** the request is refused with a message to start the analysis, and nothing is changed

#### Scenario: Same units in the browser and on the server
- **WHEN** the page rebuilds the units of a saved analysis
- **THEN** they have the same ids and text as the units the server classified

### Requirement: A new analysis uses version 4 units
A new or restarted analysis SHALL use version 4: the units of the unit step, made per turn from the sentences cut at strong punctuation. It SHALL make no request to Jev for sentence ends, and SHALL be refused for a transcript that has no sentence punctuation.

#### Scenario: New analysis
- **WHEN** the user runs an analysis on a run that has none
- **THEN** it uses version 4, saves the grouping of every turn before classifying, and records the version, without asking Jev for sentence ends

#### Scenario: Re-running
- **WHEN** the user restarts an analysis
- **THEN** the old labels are discarded and the new analysis takes the grouping of the unit step

#### Scenario: Transcript without punctuation
- **WHEN** the user starts a new analysis on a run whose transcript has no sentence punctuation
- **THEN** the request is refused with a message to load the video again through the source form, and nothing is changed

### Requirement: The links are saved after every turn
The analysis SHALL save the links of the units of each turn when that turn is done. It SHALL send the first turn alone and then the other turns at the same time, up to the exchange concurrency setting. A continued analysis SHALL send only the turns that have a unit without a saved link. When OpenRouter fails for a turn after its own retries, the analysis SHALL fail with the message and keep the saved links.

#### Scenario: Cancel during the exchange pass
- **WHEN** the user cancels the analysis after 40 of 89 turns have links and then continues it
- **THEN** only the 49 other turns are sent, and the links of the 40 turns are not changed

#### Scenario: Progress
- **WHEN** the analysis is in the exchange pass
- **THEN** the progress names the pass and counts the turns

### Requirement: The units that fail the exchange check are saved
When the answer for a turn still fails the check after it was asked once more, the analysis SHALL save the number of the turn, its speaker and the units whose link is not complete for that reason (the units with a part of the wrong form, or all the units of the turn when the answer did not give the units of the turn). A new exchange pass SHALL start with an empty list. The published bundle SHALL NOT hold the list.

#### Scenario: One unit fails twice
- **WHEN** one unit of turn 39 has no `asks` value in the first answer and in the second answer
- **THEN** that unit does not ask, and the analysis saves turn 39, its speaker and that unit

#### Scenario: Redo
- **WHEN** the user does the reply passes again and every turn passes the check
- **THEN** the saved list is empty

### Requirement: The analysis card names the turns that failed the exchange check
When the analysis has turns in that list and no job runs, the card of the analysis step SHALL show one line with the number of such turns, and for each of them the turn number, the speaker and the number of units. The line SHALL say that 「只重做交鋒分析」 tries again.

#### Scenario: One turn fails
- **WHEN** the analysis is done and one unit of turn 39 did not pass the check
- **THEN** the card shows 「有 1 輪的交鋒沒有找完整（第 39 輪，…，1 個單位）…可以按「只重做交鋒分析」再試一次。」

#### Scenario: No turn fails
- **WHEN** every turn passed the check
- **THEN** the card shows no such line

#### Scenario: A job runs
- **WHEN** the analysis runs
- **THEN** the line is not shown

### Requirement: The model cost is saved
The analysis SHALL save the exchange model and the sum of the costs that OpenRouter gives for the exchange requests, the discussion point request and the recheck requests (see `confidence-recheck`), in US dollars.

#### Scenario: Cost
- **WHEN** the analysis is done with the default exchange model
- **THEN** the saved analysis has the exchange model and the cost

#### Scenario: Cost of the recheck
- **WHEN** the analysis is done and the recheck model chose again for some answers
- **THEN** the saved cost includes the recheck requests

### Requirement: Runs are grouped into collections
The system SHALL keep the collections (分區) in the file `data/collections.json`: a list in the order the user gives, where each collection has an id, a name and the ids of its runs. The id of a collection SHALL NOT change when the collection is renamed. A run SHALL be in one collection at most. A run in no collection SHALL be in 「未歸類」, which is not stored in the file, is always last, and cannot be renamed, deleted or moved.

The system SHALL let the user add a collection (it goes last), rename it, delete it, give a new order of all collections, and move a run to a collection or to 「未歸類」. A deleted collection SHALL send its runs to 「未歸類」 and SHALL NOT delete a run. A name SHALL be trimmed and SHALL be refused when it is empty, longer than 20 characters, the name of another collection, or 「未歸類」. A new run SHALL be in 「未歸類」. Every change SHALL be written so that a failure never leaves half a file, and changes SHALL be done one after the other. A change SHALL be possible while a step of a run in the collection is running.

#### Scenario: Add and order
- **WHEN** the user adds 「2024總統大選」, 「2026公投」 and 「2026地方選舉」, then gives the order 2026地方選舉, 2026公投, 2024總統大選
- **THEN** `data/collections.json` lists the three collections in that order

#### Scenario: Move a run
- **WHEN** a run in 「2026公投」 is moved to 「2026地方選舉」
- **THEN** 「2026地方選舉」 lists the run and 「2026公投」 does not

#### Scenario: Delete a collection
- **WHEN** the user deletes a collection with two runs
- **THEN** the two runs are in 「未歸類」 and their folders stay

#### Scenario: Refused name
- **WHEN** the user names a collection 「未歸類」, an empty name, a name of 21 characters or the name of another collection
- **THEN** the change is refused with a reason and the file does not change

#### Scenario: Change during a step
- **WHEN** the analysis of a run is running and the user renames its collection or moves the run
- **THEN** the change is saved and the analysis goes on in the same folder
