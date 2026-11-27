## MODIFIED Requirements

### Requirement: Settings come from the .env file
The app SHALL read its settings (API keys, models, pipeline parameters, data folder, port) from the environment and from a `.env` file in the project folder, both in development and after a build. At start, a value set in the environment SHALL win over the same value in `.env`. A setting saved on the settings page SHALL be written to `.env` and SHALL be used from then on without a restart, over the value the app started with. A step SHALL read the settings it needs when it starts.

#### Scenario: Keys in .env after a build
- **WHEN** `.env` contains `TYPESAFE_API_KEY` and `OPENROUTER_API_KEY` and the user starts the built app
- **THEN** the app runs with Jev and OpenRouter, not in mock mode

#### Scenario: No Jev key
- **WHEN** no `TYPESAFE_API_KEY` is set and `OPENROUTER_API_KEY` is set
- **THEN** the classification uses the keyword classifier, and every step that uses OpenRouter (candidates, turn model, unit split, exchanges, recheck, discussion points, policy summary) sends its requests

#### Scenario: Mock mode
- **WHEN** `MOCK=1` is set
- **THEN** the app is in mock mode: it sends no request to Jev, OpenRouter or the transcription service, even when the keys are set

#### Scenario: Saved without a restart
- **WHEN** the user saves a new text model on the settings page
- **THEN** the next speaker suggestion uses it, and after a restart the app reads it from `.env`

#### Scenario: Transcription in mock mode
- **WHEN** the user starts a transcription with `MOCK=1` and no reference transcript that has its own times and punctuation
- **THEN** the transcript step fails with a message that the app is in mock mode, and no audio is sent
