# Spec Delta

## ADDED Requirements

### Requirement: Candidates are summarized at the same time
The summary SHALL be made for several candidates at the same time, at most four by default; the environment variable `SUMMARY_CONCURRENCY` SHALL change the number (1 to 12). Each result SHALL be saved when it is ready and kept in the order of the candidates. A failure of one candidate SHALL NOT stop the others. Cancel SHALL stop every running request and keep what is saved.

#### Scenario: Two requests at once
- **WHEN** two candidates have policy sentences
- **THEN** both requests are sent before either answers

#### Scenario: Order of the results
- **WHEN** the candidates finish in another order
- **THEN** the saved results are in the order of the candidates

#### Scenario: One fails
- **WHEN** the request of one candidate fails
- **THEN** that candidate is saved with its error and the others are made and saved

#### Scenario: Cancel
- **WHEN** the user cancels while several requests run
- **THEN** all requests stop and the results already saved are kept
