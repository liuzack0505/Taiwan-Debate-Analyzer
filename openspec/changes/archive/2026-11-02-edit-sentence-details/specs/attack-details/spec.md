# Spec Delta

## MODIFIED Requirements

### Requirement: The panel follows corrections and needs no server call
The counts, the pairs and the panel SHALL be computed from the labels, the manual corrections (category and target) and the defense links that are already on the page. A manual correction that changes a sentence into or out of attack SHALL update the matrix and the panel at once. The panel SHALL NOT call the server.

#### Scenario: Correction removes an attack
- **WHEN** the user changes the only attack of a pair to another category
- **THEN** that cell becomes a count of zero and is no longer a control, and the panel selects another cell or says that no attack was found

#### Scenario: Target corrected
- **WHEN** the user changes the target of an attack sentence to another candidate
- **THEN** the count moves from the old cell to the new one and the panel follows, without a server call

#### Scenario: Read-only use
- **WHEN** the matrix is shown from saved data without editing tools
- **THEN** the panel works the same way
