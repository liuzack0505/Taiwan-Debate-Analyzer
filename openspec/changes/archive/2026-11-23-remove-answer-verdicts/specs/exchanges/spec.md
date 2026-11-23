# Spec Delta

## ADDED Requirements

### Requirement: The pages compute from the links
The tracks, the graph of a discussion point, the replies of an attack and the lines of the explore page SHALL all be computed from the saved links when the run is read. The system SHALL NOT save or compute a second structure for any of them.

#### Scenario: A graph and the explore page
- **WHEN** a unit replies to a question in the saved links
- **THEN** the graph of the point and the explore page both draw a line between the two units

### Requirement: No unit has a role tag
The system SHALL NOT compute or save a role (問, 攻擊, 鋪陳, 回應, 反應) for a unit, and no page and no download SHALL show one. A unit that replies to a reply SHALL be drawn under it in the graph as each other reply is.

#### Scenario: A second answer after a comment
- **WHEN** the asker says that the answer did not answer the question, and the other candidate then replies to that unit
- **THEN** the second answer is under the unit of the asker in the graph, which is under the first answer

#### Scenario: No tag on the pages
- **WHEN** the user reads the graph of a point, the explore page or the unit list
- **THEN** no unit shows 問, 攻擊, 鋪陳, 回應 or 反應 as a tag

## MODIFIED Requirements

### Requirement: A unit asks only when it wants an answer
A unit SHALL have `asks` when the other side can give an answer to it (a fact, a reason, a plan or a position), also when the tone is hostile. A unit that only uses a question to accuse, and does not wait for an answer, SHALL NOT have `asks`.

#### Scenario: A hostile question
- **WHEN** a candidate says 「你有沒有親自去看過這些受害者的家屬？」
- **THEN** the unit has `asks`

#### Scenario: Who said this
- **WHEN** a candidate says 「雙城論壇是滲透的破口，這句話是誰說的？」
- **THEN** the unit has no `asks`

### Requirement: The exchange pass is disclosed and estimated
The note that tells the user what is sent to OpenRouter SHALL name the step that finds the exchanges. When an exchange model is used, the card of the analysis step SHALL give an estimate of the exchange step after the Jev estimate. The estimate SHALL count one request for each turn of every speaker and SHALL include the discussion point request (see `discussion-points`).

#### Scenario: Disclosure
- **WHEN** the user reads the note about external processing on the home page
- **THEN** it names the step that finds who asks and who replies

#### Scenario: Estimate
- **WHEN** the exchange model is the default Claude Haiku 5.5 and the analysis step is open for a debate of about 29,000 characters and 89 turns
- **THEN** the card says 「找交鋒粗估約 …」 with a cost of about US$0.13

### Requirement: The downloads give the links of each unit
The downloaded CSV and JSON SHALL give, for each unit, whether it asks for an answer and the units that it replies to. They SHALL NOT have a speech act, a parent, a link kind, a role tag, a reaction kind or an answer judgment.

#### Scenario: CSV
- **WHEN** the user downloads the CSV of an analysis with links
- **THEN** each row has the columns `asks` and `points_at` (unit ids joined with a space), and no column `exchange_role`, `reaction` or `judgments`

## REMOVED Requirements

### Requirement: Every reader uses the links
**Reason**: The requirement named the judged questions, the evidence of a verdict and the reactions, which are removed.
**Migration**: None. See "The pages compute from the links".

### Requirement: A reply is a response or a reaction
**Reason**: The split was used only to choose the evidence of a verdict and the units that get a reaction kind, and both are removed.
**Migration**: None. The rule that no page shows a role tag is now in "No unit has a role tag".
