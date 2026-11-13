## ADDED Requirements

### Requirement: Two candidates in a row are a reminder
Two turns that follow each other, neither is skipped, and both are by candidates who are not the same person, SHALL be a reminder, unless at least one of the two turns is in a cross-examination section. A turn that is not classified counts as a normal section. A host turn followed by a media-person turn, or the other way round, SHALL NOT be a reminder.

#### Scenario: Two candidates speak in a row
- **WHEN** the turns are the host, candidate 1, candidate 2, the host, and the turn of candidate 2 is not classified
- **THEN** the pair of candidate 1 and candidate 2 is a reminder

#### Scenario: Turns alternate
- **WHEN** the turns are the host and a candidate in turn, with a media person introduced by the host
- **THEN** there is no reminder

#### Scenario: A cross-examination
- **WHEN** the turn of candidate 2 is classified as 交叉詰問
- **THEN** the pair is not a reminder, and it is a reminder again when the kind is cleared

#### Scenario: A skipped turn between
- **WHEN** a skipped turn is between the turns of two candidates
- **THEN** the pair is not a reminder

### Requirement: The reminders are listed in step 2
Step 2 SHALL list the reminders. Each row SHALL show the time of the second turn, the names of the two candidates, the section kind of the second turn (or that it is not classified), the end of the first turn and the start of the second turn. Each row SHALL have 「看這裡」, which goes to the second turn in the video and the transcript, and 「沒問題」, which hides the row until the page is loaded again.

#### Scenario: One reminder
- **WHEN** the pair of candidate 1 and candidate 2 is a reminder and the turn of candidate 2 is not classified
- **THEN** the list says 「1 處發言順序可能有誤」 and has one row 「林志明 → 陳美玲（沒分類）」

#### Scenario: Look at it
- **WHEN** the user clicks 「看這裡」 in a row
- **THEN** the video goes to that turn, and the transcript scrolls to its first sentence and gives it the focus

#### Scenario: No problem
- **WHEN** the user clicks 「沒問題」 in a row
- **THEN** the row disappears, nothing is saved, and the row is listed again after the page is loaded again

### Requirement: A reminder is tagged in the transcript
The banner of the second turn of a reminder SHALL show the tag 「請檢查」 while its row is listed.

#### Scenario: The tag follows the row
- **WHEN** the turn of candidate 2 is a reminder, and then the user clicks 「沒問題」 in its row
- **THEN** the banner has the tag first, and has no tag after the click

### Requirement: The reminders follow the edits and never block
The list SHALL be calculated from the current turns and section kinds, so that it changes when the user changes a turn point, a speaker or a section kind. It SHALL be shown only when the speakers of the run can be edited and the speaker model is not running. It SHALL NOT disable any button, and SHALL NOT change the turn points or the sections.

#### Scenario: The next step stays open
- **WHEN** the list has rows and every turn point has a speaker
- **THEN** 「下一步」 is enabled

#### Scenario: A run that cannot be edited
- **WHEN** the user opens the built-in sample
- **THEN** no list is shown

#### Scenario: A kind is changed
- **WHEN** the user classifies the turn of the second candidate as 交叉詰問
- **THEN** the row and the tag disappear, and they come back when the kind is cleared
