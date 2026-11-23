# Spec Delta

## REMOVED Requirements

### Requirement: A candidate unit can reply to an earlier unit
**Reason**: Replaced by "Each unit has one saved link" in `exchanges`: every unit (also of the moderator and the media) has a link, a unit can reply to several units, and a reply holds the sentences that it answers.
**Migration**: None. The owner analyzes the run again.

### Requirement: A changed link is saved and the chains follow
**Reason**: The links are read-only (decision of the owner).
**Migration**: None. A saved correction of a parent is refused.

### Requirement: Each link has a kind
**Reason**: A link has no kind from rules on rounds. The system computes from the links only whether a reply is a response or a reaction (see `exchanges`), and no page shows it as a tag.
**Migration**: None. The pages show the lines, the answer verdicts and the reaction kinds.

### Requirement: Rounds come from the turn order
**Reason**: Nothing in the analysis reads the position of a turn.
**Migration**: None.

### Requirement: The kinds follow the corrections
**Reason**: There are no link kinds and no corrections of links.
**Migration**: None.

### Requirement: The reply links are disclosed and estimated
**Reason**: Replaced by "The exchange pass is disclosed and estimated" in `exchanges`.
**Migration**: None.
