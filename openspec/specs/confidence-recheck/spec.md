# confidence-recheck Specification

## Purpose
Lets a model that reads the whole debate choose again where Jev is not sure, so that a wrong answer made from a short context does not spread into the links, the verdicts and the statistics.

## Requirements

### Requirement: An answer of Jev is not sure when its confidence is below the threshold
The analysis SHALL read the 信心門檻 (`LOW_CONFIDENCE`) once at its start and save it. A classification field SHALL be not sure when its own confidence is below the threshold. The system SHALL use the same threshold for the 建議複查 notice.

#### Scenario: Only some fields are low
- **WHEN** a candidate unit has the confidences category 0.97, topic 0.49, target 0.85, defense type 0.93 and speech act 0.74 at a threshold of 50 %
- **THEN** only the topic is not sure

#### Scenario: The threshold is saved
- **WHEN** the owner sets the threshold to 60 % and starts an analysis
- **THEN** the analysis uses 60 % for the whole run, also when the setting changes before it continues

### Requirement: A judgment or a follow-up is not sure by the confidence of its answer
An answer judgment SHALL be not sure when the confidence of its answered value is below the threshold, and, when it is not replied to, also when the confidence of its type of non-reply is below the threshold. A follow-up kind SHALL be not sure when its confidence is below the threshold.

#### Scenario: A judgment that is sure about not replying
- **WHEN** a judgment is not replied to with a confidence of 90 %, and its type of non-reply has 30 %
- **THEN** it is not sure, and only its type of non-reply is asked

#### Scenario: A follow-up
- **WHEN** a follow-up kind has a confidence of 40 % at a threshold of 50 %
- **THEN** it is not sure

### Requirement: A recheck model chooses again for the answers that are not sure
For each answer that is not sure, the system SHALL send a request to the recheck model (`RECHECK_MODEL`, default Claude Haiku 5.5). The request SHALL hold the whole transcript in the form of the reply links, marked for the cache of the provider, and a batch of items. The model SHALL choose one value for each named field of each item from the choices of that field.

#### Scenario: A rhetorical attack taken for a question
- **WHEN** Jev gave a candidate's rhetorical attack the speech act question with a confidence below the threshold, and the model reads the whole debate and chooses assertion
- **THEN** the unit has the speech act assertion, and it is not a question to judge

#### Scenario: The transcript is the same for every batch
- **WHEN** a recheck sends three batches
- **THEN** each request starts with the same whole transcript, so that the provider can read it from the cache

### Requirement: An item names only the fields that are not sure
Each item SHALL name the unit or the question, hold the same instructions and choices that Jev got for each field it names, and name only the fields that are not sure. The other fields of the item SHALL keep the answer of Jev.

#### Scenario: One field of a unit
- **WHEN** only the topic of a unit is not sure
- **THEN** the request asks for the topic of that unit only, with the choices of the topic question, and the category, target, defense type and speech act keep the answers of Jev

#### Scenario: A judgment
- **WHEN** the answer judgment of a question for a candidate is below the threshold
- **THEN** the request holds the question and the reply of that candidate, and asks for both the answered value and the type of non-reply

#### Scenario: Only the type of non-reply is low
- **WHEN** Jev is sure that a question was not replied to, with the type of non-reply at a confidence below the threshold
- **THEN** the request asks for the type of non-reply only, and the answered value stays

#### Scenario: A follow-up
- **WHEN** the follow-up kind of a unit is below the threshold
- **THEN** the request holds the question, the reply and the unit, and asks for the kind

### Requirement: The answer of the recheck model is checked
The system SHALL accept an answer only when every item appears once, every named field has a value, and every value is one of the choices of its field. When the answer does not pass, the system SHALL tell the model what is wrong and ask once more. A field whose value still does not pass SHALL keep the answer of Jev. A failure of the network or of the key, and a cancel, SHALL stop the analysis and SHALL NOT change a saved answer.

#### Scenario: A value that is not a choice
- **WHEN** the model answers a speech act that is not question, assertion or other, also at the second request
- **THEN** the unit keeps the speech act of Jev, and the other fields of the answer that pass are used

### Requirement: The new answer replaces the value and the answer of Jev is kept
The value that the recheck model chose SHALL replace the value of that field in the label, the judgment or the follow-up, so that the statistics, the links, the explore page, the exports and the published bundle use it. The analysis SHALL keep the answer of Jev and its confidence for each field that was asked, and SHALL mark the field as asked also when the model chose the same value. The user's own corrections SHALL still win over both.

#### Scenario: The model chooses the same value
- **WHEN** the recheck model chooses the value that Jev chose
- **THEN** the value does not change, and the field is marked as asked, so that a continue does not ask it again

#### Scenario: The user corrected the field
- **WHEN** the user changed the category of a unit, and the recheck model chose another one
- **THEN** the category of the user is the one that counts, and the model's two answers are kept

### Requirement: The rechecks run in the order of the passes
The recheck of the classification SHALL run after the acts of the moderator and media units and before the reply links, so that the links, the questions to judge and the follow-ups use the new speech acts and categories. The recheck of the judgments SHALL run after the judgments, and the recheck of the follow-ups SHALL run after the follow-ups.

#### Scenario: Links use the new speech act
- **WHEN** the recheck changes the speech act of a unit from question to assertion
- **THEN** the reply links and the questions to judge are made with the speech act assertion

#### Scenario: Continue after a cancel
- **WHEN** the analysis is cancelled in the middle of the recheck of the classification and the user continues
- **THEN** only the answers that are not sure and not yet asked are sent

### Requirement: A recheck sends its requests in batches and saves after each batch
Each recheck SHALL send the first request alone and the others together, with the same number of requests at once as the reply links, and SHALL save after every batch. A continue after a stop SHALL ask only the answers that are not sure and not yet asked.

#### Scenario: First request alone
- **WHEN** a recheck has three batches
- **THEN** the first request is sent alone, and the other two are sent together after it

### Requirement: No recheck without a recheck model
When the analysis runs in mock mode or without an OpenRouter key, the system SHALL send no recheck request and SHALL keep every answer of Jev.

#### Scenario: Mock mode
- **WHEN** the owner runs an analysis in mock mode
- **THEN** no recheck request is sent and no field is marked as asked

### Requirement: The results show what the recheck model chose
The unit list SHALL mark each field that the recheck model chose again, and for the category it SHALL show the answer of Jev with its confidence when the value changed. The hover card of the explore page in the app SHALL show the same for the category and the topic. The public site SHALL NOT show the answer of Jev or a confidence.

#### Scenario: The unit list
- **WHEN** Jev chose 防禦 with 42 % and the recheck model chose 攻擊
- **THEN** the row shows 攻擊 with the mark 「Haiku 重選」 and the line 「Jev：防禦 42%」

#### Scenario: The public site
- **WHEN** a published unit has a rechecked category
- **THEN** the public explore card shows the category and no confidence and no line about Jev
