# Spec Delta

## MODIFIED Requirements

### Requirement: The link cost is saved
The analysis SHALL save the link model and the sum of the costs that OpenRouter gives for the link requests and the discussion point request, in US dollars.

#### Scenario: Cost
- **WHEN** the analysis is done with the default link model
- **THEN** the saved analysis has the link model and the link cost

### Requirement: The reply passes can be done again alone
For a version 4 analysis whose candidate units all have a label, the user SHALL be able to do only the reply passes again: the acts of the moderator and media units, the reply links, the discussion points, the answer judgments and the follow-ups. The system SHALL keep the units, the labels and the user's corrections, SHALL send no classification request, and SHALL use the current models and pipeline settings for the reply passes. It SHALL remove the old reply results when it starts, and the corrections of points and of point titles, because the new points have other ids.

#### Scenario: Only the reply passes
- **WHEN** the user does the reply passes again on a done analysis with 350 labels and a corrected category
- **THEN** no classification request is sent, the 350 labels and the correction stay, and the host acts, links, points, judgments and follow-ups are made again

### Requirement: Redoing the reply passes can be cancelled and continued
The user SHALL be able to cancel the reply passes. A cancelled or failed run SHALL continue with continue, which does only the reply parts that are missing. The analysis SHALL save the sections that its reply passes used. A continued analysis SHALL send the discussion point request only when no list of points is saved. A continued analysis whose saved sections differ from the current sections SHALL do the links, the discussion points, the answer judgments and the follow-ups again with the current sections.

#### Scenario: Cancel and continue
- **WHEN** the user cancels it in the link pass and then continues
- **THEN** the step is failed with the labels and the saved links kept, and the continued job sends no classification request and does not send the turns that have links again

#### Scenario: Continue after a kind change
- **WHEN** the reply passes were cancelled, the user then changed the kind of a turn, and continues
- **THEN** the links, points, judgments and follow-ups are made again with the new sections

#### Scenario: Cancel in the point pass
- **WHEN** the user cancels the analysis while the discussion point request runs and then continues
- **THEN** no turn is sent for links again and the point request is sent again

### Requirement: Manual corrections do not replace the analysis and unknown fields are refused
The system SHALL save the user's manual corrections through a request that changes only the corrections, and SHALL NOT accept labels from the page. A correction SHALL cover the category, topic, target, defense method, speech act, parent, discussion points or follow-up kind of a unit, the title of a discussion point, or the answered value or type of non-reply of a question for a candidate. A correction that equals the model's value SHALL NOT be kept. A correction with an unknown field or value SHALL be rejected.

#### Scenario: Correct a category
- **WHEN** the user changes the category of a sentence in a finished or partial analysis
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a detail
- **WHEN** the user changes the target, the topic, the defense method or the speech act of a unit
- **THEN** the correction is saved in the run and the saved labels are unchanged

#### Scenario: Correct a link or a judgment
- **WHEN** the user changes the parent of a unit, the answered value or the type of non-reply of a question, or the follow-up kind of a unit
- **THEN** the correction is saved in the run and the saved model values are unchanged

#### Scenario: Correct a point
- **WHEN** the user puts a unit into a second discussion point, takes it out of a point, or changes the title of a point
- **THEN** the correction is saved in the run and the saved points are unchanged

#### Scenario: Value that does not exist
- **WHEN** a request carries a field that the system does not know, such as the removed evidence field, or a topic, defense method, target, speech act, type of non-reply or other value that the system does not know, a parent that is not an earlier unit by another speaker, or a list of discussion points with a point that the analysis does not have
- **THEN** the request is rejected and the saved corrections are unchanged

#### Scenario: Labels sent by the page
- **WHEN** a request tries to write labels for a run
- **THEN** the request is rejected and the saved labels are unchanged
