# model-requests Specification

## Purpose
How every request to a language model (OpenRouter) behaves, for every step that uses one: asking again after an answer that fails its check, recording what the requests cost, and which settings turn the requests off.

## Requirements

### Requirement: A bad answer is shown to the model when it is asked again
When the answer of the language model fails the check of its step, and the step may ask again, the system SHALL send the same request again with the bad answer and the reasons it failed, so that the model can correct it. This SHALL be the same for every step that uses a language model.

#### Scenario: Unit split asked again
- **WHEN** the answer for the units of a turn is not valid JSON and the step asks again
- **THEN** the second request holds the first request, the first answer as the model's answer, and a message that names what was wrong

#### Scenario: Answer still bad after the last try
- **WHEN** the answer still fails the check after the last try
- **THEN** the step does what it did before for a failed answer (a fallback, a recorded failure or an error), and no further request is sent

#### Scenario: A failed request is not asked again as a bad answer
- **WHEN** the request itself fails (no key, network, rate limit after its retries, or a cancel)
- **THEN** the model is not asked to correct an answer, and the step handles the failure as before

### Requirement: The cost of model requests is saved with the step
Every step that sends requests to a language model SHALL ask OpenRouter for the cost of each request and SHALL save the sum, in US dollars, with its result: the unit step with its units, the speaker step (candidate discovery, turn model and suggestions) with its speakers, the policy summary with its summary, and the analysis as before. Running a step again for only some parts SHALL add the cost of the new requests to the saved cost of the parts it keeps.

#### Scenario: Unit step cost
- **WHEN** the unit step splits 4 turns and OpenRouter reports US$0.001 for each request
- **THEN** the saved units hold a model cost of US$0.004

#### Scenario: Summary cost
- **WHEN** the policy summary sends one request per candidate for 3 candidates
- **THEN** the saved summary holds the sum of the 3 costs

#### Scenario: Speaker suggestions again
- **WHEN** the user asks for new speaker suggestions of a run whose speakers already hold a model cost
- **THEN** the saved speakers hold the earlier cost plus the cost of the new requests

### Requirement: The OpenRouter key alone turns the OpenRouter steps on
A step that uses OpenRouter SHALL send its requests when an OpenRouter key is set and the app is not in mock mode, whether or not a Jev key is set. Without an OpenRouter key, or in mock mode, it SHALL send no request and SHALL use its fallback (one unit per sentence, no named turns, simple links, no recheck, one point per track, no candidates found), except the policy summary, which is refused.

#### Scenario: No Jev key
- **WHEN** an analysis runs with an OpenRouter key and without a Jev key
- **THEN** the classification uses the keyword classifier, and the exchange pass, the recheck and the discussion points send their requests

#### Scenario: Mock mode with keys
- **WHEN** a run is split into units with `MOCK=1` and both keys set
- **THEN** no request is sent and every turn uses one unit per sentence
