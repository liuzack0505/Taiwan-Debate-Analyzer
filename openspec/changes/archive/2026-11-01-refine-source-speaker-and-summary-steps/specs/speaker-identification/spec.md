# Spec Delta

## MODIFIED Requirements

### Requirement: Candidates can be added and corrected by the user
The system SHALL let the user add a candidate with a name and an optional ballot number, rename a candidate, change its number, and remove it, so that every turn can be given to someone. Removing a candidate SHALL give its turns to the host. The user SHALL do this on the candidate card of the video source step, as soon as the run has its transcript; the speaker segmentation step SHALL show the candidates but SHALL NOT edit them.

#### Scenario: Discovery found nobody
- **WHEN** no candidate was found automatically
- **THEN** the user can add the candidates by hand and the speaker step can be completed

#### Scenario: Removing a candidate
- **WHEN** the user removes a candidate who has marked turns
- **THEN** those turns belong to the host

#### Scenario: Speaker step shows, not edits
- **WHEN** the speaker segmentation step is open
- **THEN** the candidates are shown as plain chips with their speaking time, with no control to add, rename or remove a candidate

### Requirement: Candidates can be found again for an existing run
The system SHALL let the user ask, from the candidate card of the video source step of a run, to find the candidates and the suggested turn points again. It SHALL read the video's title and description again (YouTube sources) and run the same discovery as at the first load, then merge the result into the run's saved assignment without removing anything the user made.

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

## ADDED Requirements

### Requirement: Suggested turn points are ordinary turn points with a tag
The suggestions SHALL be the initial marks of a run that has none and SHALL be shown in the transcript as ordinary turn points with a "suggested" tag. The user SHALL remove or move a suggested turn point like any other; moving it or changing its speaker SHALL make it an ordinary turn point. The user SHALL be able to ask for suggestions again at any time. A suggestion SHALL never replace a mark the user made. The step SHALL NOT have a separate panel for confirming or clearing all suggestions.

#### Scenario: Suggested points are in the transcript
- **WHEN** a run starts with suggestions from the description
- **THEN** each suggested turn point is in the transcript with the suggested tag and can be removed or moved by the user

#### Scenario: Moving a suggestion
- **WHEN** the user moves a suggested turn point or changes who it gives the turn to
- **THEN** it is an ordinary turn point without the suggested tag

#### Scenario: Asking again
- **WHEN** the user asks for suggestions again on a run that has marks
- **THEN** old suggested marks are replaced by new ones, the user's own marks are kept, and a suggestion on a cue that has a user mark is dropped

#### Scenario: User marks are never replaced
- **WHEN** a suggestion and a user mark fall on the same cue
- **THEN** the user's mark stays

## REMOVED Requirements

### Requirement: Suggestions are shown as suggested and never replace the user's marks
**Reason**: Replaced by "Suggested turn points are ordinary turn points with a tag": the panel to confirm or clear all suggestions is removed.
**Migration**: Leave the suggested turn points as they are, or remove or move them one by one in the transcript.
