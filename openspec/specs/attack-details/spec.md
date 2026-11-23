# attack-details Specification

## Purpose
Let the user see which sentences make up each count in the "who attacks whom" matrix, and how the target answered each attack, one attack at a time.

## Requirements

### Requirement: A matrix cell opens its attack details
Each cell of the attack matrix that has a count above zero SHALL be a control. A click on it SHALL select that attacker and target and show a detail panel beside the matrix, with the attacker, the target and the number of attacks. Cells with a count of zero and the cells where the attacker is the target SHALL NOT be controls. The selected cell SHALL be marked.

#### Scenario: Select a cell
- **WHEN** the user clicks the cell of attacker X and target Y that has a count of 2
- **THEN** the cell is marked and the panel shows "X → Y" with 2 attacks

#### Scenario: Empty cell
- **WHEN** the user tries to click a cell with a count of zero
- **THEN** nothing is selected and the panel does not change

#### Scenario: First selection
- **WHEN** the matrix is shown for the first time and at least one cell has attacks
- **THEN** the first cell with attacks, in row then column order, is selected

#### Scenario: No attacks
- **WHEN** no candidate attacked anyone
- **THEN** no cell is a control and the panel says that no attack was found

### Requirement: The panel shows one attack with its replies at a time
The panel SHALL list the attacks of the selected pair in time order and show one attack at a time. It SHALL show the attack unit with its time, and under it every reply to that attack: each unit of the attacked candidate that is below the attack unit in the links (it replies to the attack unit, or to a unit that is below it; see `exchanges`), of any category, each with the speaker, its time and its category (with the defense method for a defense). When there is no reply, the panel SHALL say that no reply was found. An attack on someone who is not a candidate SHALL have no replies. The panel SHALL keep a fixed minimum height so that the page does not change size when the attack changes.

#### Scenario: Attack with a reply
- **WHEN** the selected attack has one reply unit, which is a defense
- **THEN** the attack unit is shown and the reply is shown under it, indented, with its speaker, time, 防禦 and its defense method

#### Scenario: A counter-attack as a reply
- **WHEN** the attacked candidate replies to the attack with a unit labelled attack
- **THEN** the unit is shown under the attack as a reply with the category 攻擊

#### Scenario: Attack with two replies
- **WHEN** two units of the attacked candidate reply to the attack
- **THEN** both are shown under the attack in time order

#### Scenario: No reply
- **WHEN** no unit of the attacked candidate replies to the attack
- **THEN** the panel says that no reply to this unit was found

### Requirement: Previous and next buttons change the attack
The panel SHALL show a counter such as "1 / 2" and previous and next buttons. The previous button SHALL be disabled on the first attack and the next button on the last. The left and right arrow keys SHALL do the same when the buttons or the panel have focus. Selecting another cell SHALL show its first attack.

#### Scenario: Next attack
- **WHEN** the user presses the next button on attack 1 of 2
- **THEN** attack 2 is shown and the counter reads "2 / 2" and the next button is disabled

#### Scenario: Another cell
- **WHEN** the user is on attack 2 of a pair and selects another cell
- **THEN** the first attack of the new pair is shown

#### Scenario: Single attack
- **WHEN** the pair has only one attack
- **THEN** both buttons are disabled

### Requirement: Times in the panel open the video at that sentence
Every time in the panel SHALL be a control. In a view that has no video, such as the sentence classification view, it SHALL open the speaker segmentation view at that sentence and move the video there; in a view that has the video it SHALL move the video. Changing the attack or the selected cell SHALL NOT move the video or change the view.

#### Scenario: Click a time
- **WHEN** the user clicks the time of a reply on the sentence classification page
- **THEN** the speaker segmentation view opens, the video moves to the start of that sentence and that sentence is the current line

#### Scenario: Page through attacks
- **WHEN** the user presses next or previous
- **THEN** the video does not move and the view stays the same

### Requirement: The panel follows corrections and needs no server call
The counts, the pairs and the panel SHALL be computed from the labels, the manual corrections (category and target) and the links that are already on the page. A manual correction that changes a unit into or out of attack SHALL update the matrix and the panel at once. The panel SHALL NOT call the server.

#### Scenario: Correction removes an attack
- **WHEN** the user changes the only attack of a pair to another category
- **THEN** that cell becomes a count of zero and is no longer a control, and the panel selects another cell or says that no attack was found

#### Scenario: Target corrected
- **WHEN** the user changes the target of an attack unit to another candidate
- **THEN** the count moves from the old cell to the new one and the panel follows, without a server call

#### Scenario: Parent corrected
- **WHEN** a request tries to save a parent for a unit of the attacked candidate
- **THEN** the request is refused, and the replies of the attack still come only from the links

#### Scenario: Read-only use
- **WHEN** the matrix is shown from saved data without editing tools, as on the public site
- **THEN** the panel works the same way, with the links of the saved data
