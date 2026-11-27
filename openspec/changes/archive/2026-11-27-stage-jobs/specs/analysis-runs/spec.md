## RENAMED Requirements

- FROM: `### Requirement: One analysis at a time per run`
- TO: `### Requirement: One running step per run`

## MODIFIED Requirements

### Requirement: One running step per run
A run SHALL have at most one running step. While a step of a run runs, the system SHALL refuse with an error any request that starts, finishes or saves a step of that run, SHALL name the running step in the error, and SHALL leave the running step and its saved results unchanged. The running step's own work and the user's label corrections SHALL still be saved.

#### Scenario: Second start refused
- **WHEN** a second analysis is requested for a run whose analysis step is running
- **THEN** the request is refused with an error and the first analysis continues

#### Scenario: Speaker save refused during the analysis
- **WHEN** the user saves changed speaker marks of a run whose analysis step is running
- **THEN** the request is refused with an error that names the analysis step, the analysis continues, and its saved labels are not removed

#### Scenario: Speaker suggestion refused during another step
- **WHEN** the user asks for new speaker suggestions for a run whose unit step or analysis step is running
- **THEN** the request is refused before any request is sent to the language model

#### Scenario: Analysis refused while the units are split
- **WHEN** the user continues an analysis, or asks for the reply passes again, while the unit step of the run is running
- **THEN** the request is refused with an error that names the unit step and the unit step continues

#### Scenario: Transcript edit refused during a later step
- **WHEN** the user saves a changed transcript of a run whose unit step, analysis step or summary step is running
- **THEN** the request is refused with an error and the running step continues

#### Scenario: Corrections accepted during the analysis
- **WHEN** the user corrects the category of a unit while the analysis of that run runs
- **THEN** the correction is saved and is still in the result when the analysis finishes

#### Scenario: Other runs are not affected
- **WHEN** a step of one run is running
- **THEN** the user can start, save or finish any step of another run
