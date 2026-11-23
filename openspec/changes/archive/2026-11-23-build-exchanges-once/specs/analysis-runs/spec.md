# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
- **THEN** the run folder contains the labels, the link of each unit, the discussion points, the answer judgments, the reaction kinds, manual overrides, and the model, token and model cost information, and the analysis step is done

#### Scenario: Summary step result saved
- **WHEN** the policy summary finishes for every candidate
- **THEN** the run folder contains each candidate's directions, ideas and the sentences they were made from, and the summary step is done

#### Scenario: Failure recorded
- **WHEN** a step fails
- **THEN** that step is recorded as failed with its error message and earlier steps keep their saved results

#### Scenario: Pasted and sample sources
- **WHEN** the source is pasted text or the built-in sample
- **THEN** the transcript step is recorded as done immediately with that text

### Requirement: The reply passes can be done again alone
For an analysis whose candidate units all have a label, the user SHALL be able to do only the reply passes again: the exchange pass, the discussion points, the answer judgments and the reaction kinds, with the rechecks of the judgments and of the reactions. The system SHALL keep the units, the labels, the answers that the recheck model chose for the labels, and the user's corrections of labels, SHALL send no classification request to Jev, and SHALL use the current models and pipeline settings for the reply passes. It SHALL remove the old reply results when it starts.

#### Scenario: Only the reply passes
- **WHEN** the user does the reply passes again on a done analysis with 350 labels and a corrected category
- **THEN** no classification request is sent, the 350 labels and the correction stay, and the links, points, judgments and reaction kinds are made again

#### Scenario: The rechecked labels stay
- **WHEN** the user does the reply passes again on an analysis whose labels were rechecked
- **THEN** the labels keep the values that the recheck model chose, and the labels are not asked again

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
The system SHALL save the user's manual corrections through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction SHALL cover the category, topic, target or defense method of a unit, or the answered value or type of non-reply of a question for a candidate. A correction that equals the model's value SHALL NOT be kept. A correction with an unknown field or value SHALL be rejected.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a detail
- **WHEN** the user changes the target, the topic or the defense method of a unit
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a link or a judgment
- **WHEN** the user changes the answered value or the type of non-reply of a question
- **THEN** the correction is saved in the run and the saved model values are unchanged

#### Scenario: Correct a point
- **WHEN** a request carries the discussion points of a unit or the title of a point
- **THEN** the request is rejected and the saved points are unchanged

#### Scenario: Value that does not exist
- **WHEN** a request carries a field that the system does not know, such as the removed speech act, parent, follow-up kind, discussion points or point title, or a topic, defense method, target, type of non-reply or other value that the system does not know
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged

## REMOVED Requirements

### Requirement: The reply links are saved after every turn
**Reason**: Replaced by "The links are saved after every turn": the links of every speaker come from one pass. There is no pass for the acts of the moderator and media units.
**Migration**: None. The owner analyzes the run again.

### Requirement: The link cost is saved
**Reason**: Replaced by "The model cost is saved".
**Migration**: None.
