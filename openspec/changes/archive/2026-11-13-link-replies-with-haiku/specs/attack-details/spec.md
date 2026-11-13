## MODIFIED Requirements

### Requirement: The panel shows one attack with its replies at a time
The panel SHALL list the attacks of the selected pair in time order and show one attack at a time. It SHALL show the attack unit with its time, and under it every reply to that attack: each unit of the attacked candidate whose parent (with the user's corrections) is the attack, of any category, each with the speaker, its time and its category (with the defense method for a defense). When there is no reply, the panel SHALL say that no reply was found. An attack on someone who is not a candidate SHALL have no replies. The panel SHALL keep a fixed minimum height so that the page does not change size when the attack changes.

#### Scenario: Attack with a reply
- **WHEN** the selected attack has one reply unit, which is a defense
- **THEN** the attack unit is shown and the reply is shown under it, indented, with its speaker, time, 防禦 and its defense method

#### Scenario: A counter-attack as a reply
- **WHEN** the attacked candidate replies to the attack with a unit labelled attack
- **THEN** the unit is shown under the attack as a reply with the category 攻擊

#### Scenario: Attack with two replies
- **WHEN** two units have the attack as their parent
- **THEN** both are shown under the attack in time order

#### Scenario: No reply
- **WHEN** no unit has the attack as its parent
- **THEN** the panel says that no reply to this unit was found

### Requirement: The panel follows corrections and needs no server call
The counts, the pairs and the panel SHALL be computed from the labels, the manual corrections (category, target and parent) and the reply links that are already on the page. A manual correction that changes a unit into or out of attack, or that changes a parent, SHALL update the matrix and the panel at once. The panel SHALL NOT call the server.

#### Scenario: Correction removes an attack
- **WHEN** the user changes the only attack of a pair to another category
- **THEN** that cell becomes a count of zero and is no longer a control, and the panel selects another cell or says that no attack was found

#### Scenario: Target corrected
- **WHEN** the user changes the target of an attack unit to another candidate
- **THEN** the count moves from the old cell to the new one and the panel follows, without a server call

#### Scenario: Parent corrected
- **WHEN** a correction gives a unit of the attacked candidate the attack as its parent
- **THEN** that unit is shown as a reply of the attack

#### Scenario: Read-only use
- **WHEN** the matrix is shown from saved data without editing tools, as on the public site
- **THEN** the panel works the same way, with the parents of the saved data
