# Spec Delta

## ADDED Requirements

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
The system SHALL send the text of the voice turns, with their times, pieces and voice labels, the candidates, the moderator and the video description, to the turn model (`TURN_MODEL`, Claude Haiku 5.5 by default). For each voice turn the model SHALL give a speaker (a candidate, the host or other) and a turn type (statement, question round or cross-examination). This SHALL happen when the speaker step makes its first suggestions and when the user asks for suggestions again.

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

## MODIFIED Requirements

### Requirement: Disclosure of external processing
The system SHALL tell the user that the video title, the description and the opening of the transcript are sent to an external service to find the candidates, that the text of the voice turns and the description are sent to the turn model to suggest the speakers and turn types, and that the model provider may retain them.

#### Scenario: Notice shown
- **WHEN** the user views the speaker step
- **THEN** a notice states what is sent to OpenRouter and its model provider to find the candidates and to suggest the speakers and turn types

### Requirement: Title and description are used to find candidates
For YouTube sources, the system SHALL use the video's title and description as context for finding candidates and, through the turn model, for suggesting speakers and turn types. It SHALL NOT send them anywhere for any other purpose.

#### Scenario: Description present
- **WHEN** the description lists the candidates
- **THEN** they are identified from it

#### Scenario: Non-YouTube source
- **WHEN** the transcript was pasted or is the built-in sample
- **THEN** no title or description is used

## REMOVED Requirements

### Requirement: Turn starts are suggested from the video description
**Reason**: The turn model reads the description with the voice turns, so the schedule no longer makes suggestions by itself.
**Migration**: None. A run with no voice segments gets no suggestions; the user places the turn points.
