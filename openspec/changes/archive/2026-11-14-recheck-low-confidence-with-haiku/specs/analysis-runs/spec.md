# Spec Delta

## MODIFIED Requirements

### Requirement: The link cost is saved
The analysis SHALL save the link model and the sum of the costs that OpenRouter gives for the link requests, the discussion point request and the recheck requests (see `confidence-recheck`), in US dollars.

#### Scenario: Cost
- **WHEN** the analysis is done with the default link model
- **THEN** the saved analysis has the link model and the link cost

#### Scenario: Cost of the recheck
- **WHEN** the analysis is done and the recheck model chose again for some answers
- **THEN** the saved cost includes the recheck requests

### Requirement: The reply passes can be done again alone
For a version 4 analysis whose candidate units all have a label, the user SHALL be able to do only the reply passes again: the acts of the moderator and media units, the reply links, the discussion points, the answer judgments and the follow-ups, with the rechecks of the judgments and of the follow-ups. The system SHALL keep the units, the labels, the answers that the recheck model chose for the labels, and the user's corrections, SHALL send no classification request to Jev, and SHALL use the current models and pipeline settings for the reply passes. It SHALL remove the old reply results when it starts, and the corrections of points and of point titles, because the new points have other ids.

#### Scenario: Only the reply passes
- **WHEN** the user does the reply passes again on a done analysis with 350 labels and a corrected category
- **THEN** no classification request is sent, the 350 labels and the correction stay, and the host acts, links, points, judgments and follow-ups are made again

#### Scenario: The rechecked labels stay
- **WHEN** the user does the reply passes again on an analysis whose labels were rechecked
- **THEN** the labels keep the values that the recheck model chose, and the labels are not asked again
