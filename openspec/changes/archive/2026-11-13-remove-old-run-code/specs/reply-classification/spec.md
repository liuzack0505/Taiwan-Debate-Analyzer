## MODIFIED Requirements

### Requirement: The user can change the reply judgments
The user SHALL be able to change the speech act of a unit, the answered value and the type of non-reply of a question for a candidate, and the follow-up kind of a unit. The changes SHALL be saved apart from the model's values, the model's values SHALL stay unchanged, and a change equal to the model's value SHALL NOT be kept.

#### Scenario: Change the type
- **WHEN** the user changes the type of non-reply from ignores the question to attacks the questioner
- **THEN** the change is saved and shown, and the model's value is unchanged

#### Scenario: Not analyzed
- **WHEN** the model did not judge a question for a candidate
- **THEN** no judgment is shown for that question and candidate until the user saves one
