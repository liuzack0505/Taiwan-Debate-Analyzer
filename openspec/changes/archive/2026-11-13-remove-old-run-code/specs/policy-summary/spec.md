## ADDED Requirements

### Requirement: A summary of each candidate's policies is made only on request
A run SHALL have a summary step after the analysis. When the analysis step is done, the system SHALL let the user start the summary step, and SHALL make a summary only when the user starts it. The summary SHALL be made by a language model through OpenRouter from the candidate's own sentences, one request per candidate. The model SHALL be the one model that also finds the candidates and suggests the speakers (`OPENROUTER_MODEL`, Claude Haiku 5.5 by default).

#### Scenario: The user asks
- **WHEN** the user presses the summary button on a complete analysis
- **THEN** a summary is made for every candidate who has policy sentences, and the analysis is not changed

#### Scenario: Not automatic
- **WHEN** an analysis finishes
- **THEN** no summary is made until the user asks

#### Scenario: Analysis not complete
- **WHEN** the analysis is partial, failed or still running
- **THEN** the summary button is not offered and a request for a summary is refused

#### Scenario: Same model as the other steps
- **WHEN** `OPENROUTER_MODEL` is not set
- **THEN** the summary is made with Claude Haiku 5.5 and the saved summary records that model

## REMOVED Requirements

### Requirement: A summary of each candidate's policies is made on request
**Reason**: Replaced by "A summary of each candidate's policies is made only on request", the same requirement without the scenario "Run saved before this step existed", which promised that runs saved with three steps open as before. AGENT.md: no compatibility code for old runs. (OpenSpec does not let a MODIFIED requirement drop a scenario, so the requirement is replaced.)
**Migration**: Nothing changes for new runs. For an old run, make a new run.
