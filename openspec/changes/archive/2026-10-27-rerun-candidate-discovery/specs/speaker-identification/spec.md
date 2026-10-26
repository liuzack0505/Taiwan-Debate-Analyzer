## ADDED Requirements

### Requirement: Candidates can be found again for an existing run
The system SHALL let the user ask, from the speakers step of a run, to find the candidates and the suggested turn points again. It SHALL read the video's title and description again (YouTube sources) and run the same discovery as at the first load, then merge the result into the run's saved assignment without removing anything the user made.

#### Scenario: Key set after the run was loaded
- **WHEN** a run was loaded with no key configured, so it has no candidates, and the user asks again after the key is configured
- **THEN** the candidates found are added to the run and the suggested turn points from the description appear, as at a first load

#### Scenario: User's candidates and marks are kept
- **WHEN** the run already has candidates the user added or edited and turn marks the user placed
- **THEN** all of them are kept unchanged, a found candidate whose name matches an existing one is not added again, and new names are added after the existing candidates

#### Scenario: Suggestions are refreshed
- **WHEN** the description now yields suggestions
- **THEN** earlier suggested marks are replaced by the new ones, the user's own marks stay, and a suggestion on a cue the user marked is dropped

#### Scenario: Candidate limit
- **WHEN** adding the found candidates would exceed the limit of candidates per run
- **THEN** only as many as fit are added and the user is told that some were not added

### Requirement: Finding again reports why nothing changed
When finding again cannot add anything, the system SHALL leave the run exactly as it was and SHALL tell the user why. It SHALL refuse when no key is configured, saying how to configure it, and SHALL refuse while an analysis of the run is running.

#### Scenario: No key configured
- **WHEN** the user asks to find the candidates again and no key is configured
- **THEN** the run is unchanged and the message says the key must be set in the environment file and the server restarted

#### Scenario: Nobody found or the service fails
- **WHEN** discovery finds no candidate or the model service cannot be reached
- **THEN** the run is unchanged and the page shows the reason

#### Scenario: Analysis running
- **WHEN** an analysis of the run is running
- **THEN** the request is refused and nothing changes

#### Scenario: Nothing new
- **WHEN** discovery finds only candidates the run already has and the suggestions are the same
- **THEN** the page says that nothing new was found and a finished analysis is kept

### Requirement: Finding again follows the rules for changing the assignment
When finding again changes the candidates or the marks of a run that has a finished analysis, the page SHALL first ask for the same confirmation as for any other change of the assignment, and the analysis SHALL be discarded only after the user confirms. Finding again SHALL NOT change a run whose assignment cannot be edited, such as the built-in sample.

#### Scenario: Run with an analysis
- **WHEN** the user asks to find the candidates again on a run with a finished analysis
- **THEN** the page asks for confirmation first, and on confirmation the changes are saved and the analysis is discarded only if the assignment changed

#### Scenario: Built-in sample
- **WHEN** the run is the built-in sample
- **THEN** the button is not offered
