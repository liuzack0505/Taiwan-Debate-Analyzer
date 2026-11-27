## ADDED Requirements

### Requirement: The summary needs a model
The system SHALL refuse to start the policy summary when it cannot send a request to the language model, that is in mock mode or without an OpenRouter key. It SHALL answer with an error that says why and, without a key, how to set it, and SHALL leave the summary step and its saved result unchanged.

#### Scenario: No OpenRouter key
- **WHEN** the user starts the policy summary of an analyzed run and no OpenRouter key is set
- **THEN** the request is refused with an error that says to set `OPENROUTER_API_KEY`, no request is sent, and the summary step stays as it was

#### Scenario: Mock mode
- **WHEN** the user starts the policy summary while `MOCK=1` is set
- **THEN** the request is refused with an error that says the app is in mock mode
