# app-runtime Specification

## Purpose
Define how the app is built, started, configured and developed, so that it runs as one local process with the user's API keys and so that development work never loses or duplicates a running job.

## Requirements

### Requirement: The app runs as one process after a build
The app SHALL serve its pages and its API from one Node process on one port. `npm run build` SHALL produce the app, and `npm start` SHALL run the built app on the port given by `PORT` (default 3000). If no build exists, `npm start` SHALL fail with a message that tells the user to run `npm run build`.

#### Scenario: Start after a build
- **WHEN** the user runs `npm run build` and then `npm start`
- **THEN** the page and every `/api/*` route answer on `http://localhost:3000`

#### Scenario: Start without a build
- **WHEN** the user runs `npm start` before any build
- **THEN** the command stops with a message that says to run `npm run build` first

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

### Requirement: Large request bodies are accepted
The API SHALL accept JSON request bodies of at least 8 MB, so that a full transcript, a long reference transcript or a full speaker assignment can be sent in one request.

#### Scenario: Long transcript for the speaker step
- **WHEN** the page sends 6,000 cues to the speaker route
- **THEN** the request is accepted and not refused for its size

### Requirement: Server work does not depend on the page
The page SHALL only send commands to the server and read state from it. Closing, reloading or leaving the page, or losing the connection, SHALL NOT stop, cancel or change any server work (finding candidates, transcription, finding speakers, analysis). Server work SHALL stop early only through an explicit cancel command or a server stop. API responses SHALL be plain JSON, not streams tied to a connection.

#### Scenario: Page closed during transcription
- **WHEN** the browser is closed while the audio chunks are being transcribed
- **THEN** the transcription continues to the end and the run's transcript step becomes done

#### Scenario: Page closed while candidates are found
- **WHEN** the page is closed while the candidates are being found
- **THEN** the search finishes on the server; for a run, its result is saved to the run

### Requirement: Development reloads keep running jobs
In development mode, a reload of server code after a file change SHALL NOT lose, stop or duplicate a running analysis or its live progress, and SHALL NOT let two writes to the same run's files overlap. Interrupted steps SHALL be marked failed only when the process starts, not on a development reload.

#### Scenario: Server file edited during an analysis
- **WHEN** an analysis is running in development mode and a server file is saved
- **THEN** the analysis continues to the end, its progress stays visible, and it is not marked interrupted

#### Scenario: Page file edited
- **WHEN** a page or component file is saved in development mode
- **THEN** the open page updates without a manual reload
