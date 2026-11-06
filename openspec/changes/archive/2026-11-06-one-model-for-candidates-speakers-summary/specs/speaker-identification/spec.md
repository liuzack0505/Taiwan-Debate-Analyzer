# Spec Delta

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Disclosure of external processing
**Reason**: The owner removed the OpenRouter notice from the speaker step. The step names the model and says what it reads, but it does not say where the text goes.
**Migration**: None. The policy summary keeps its own notice next to its button.
