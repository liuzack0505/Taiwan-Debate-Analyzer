# Spec Delta

## MODIFIED Requirements

### Requirement: Settings come from the .env file
The app SHALL read its settings (API keys, models, pipeline parameters, data folder, port) from the environment and from a `.env` file in the project folder, both in development and after a build. At start, a value set in the environment SHALL win over the same value in `.env`. A setting saved on the settings page SHALL be written to `.env` and SHALL be used from then on without a restart, over the value the app started with. A step SHALL read the settings it needs when it starts.

#### Scenario: Keys in .env after a build
- **WHEN** `.env` contains `TYPESAFE_API_KEY` and `OPENROUTER_API_KEY` and the user starts the built app
- **THEN** the app runs with Jev and OpenRouter, not in mock mode

#### Scenario: No Jev key
- **WHEN** no `TYPESAFE_API_KEY` is set
- **THEN** the app runs in mock mode, as before

#### Scenario: Saved without a restart
- **WHEN** the user saves a new text model on the settings page
- **THEN** the next speaker suggestion uses it, and after a restart the app reads it from `.env`
