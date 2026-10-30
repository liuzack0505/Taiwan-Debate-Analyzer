## MODIFIED Requirements

### Requirement: Progress while it runs
While the candidates are being found, the system SHALL show that this is running and for how long. Leaving the page or starting another load SHALL NOT cancel the search on the server; the page SHALL ignore a result that belongs to a load it has left, and a result for a run SHALL still be saved to that run.

#### Scenario: Long run
- **WHEN** the candidates are being found
- **THEN** the page shows the stage and the elapsed time

#### Scenario: Another load started during the search
- **WHEN** the user starts another load while the candidates for the first one are being found
- **THEN** the first search finishes on the server, its result does not appear in the new load, and if it belongs to a run it is saved to that run
