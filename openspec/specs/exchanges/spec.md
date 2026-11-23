# exchanges Specification

## Purpose
Finds, once, the reply links of a debate (which earlier words each unit speaks to, whether it asks for an answer, and which unit it prepares), so that the questions, the evidence of a verdict, the discussion points and the graph of a point all come from the same structure and cannot disagree.

## Requirements

### Requirement: Each unit has one saved link
The analysis SHALL save one link for each unit of the debate, with three parts: `replies` (the earlier units of other speakers that the unit speaks to, each with the sentences that are replied to), `asks` (the unit wants the other side to answer something), and `setup` (the unit only prepares a later unit of the same turn). The links SHALL come from what the unit says, and SHALL NOT come from the kind of the section or the position of the turn.

#### Scenario: A question and its answer
- **WHEN** one candidate asks 「如果這些會議都不出席，你要怎麼領導市政？」 and the other answers in the next turn
- **THEN** the question has `asks`, and each unit of the answer replies to it

#### Scenario: A debate of statements only
- **WHEN** every turn of a debate is in a statement section and one candidate attacks a claim that the other made earlier
- **THEN** the attack replies to that claim when it points back at it, and a later unit of the other candidate that answers the attack replies to the attack

### Requirement: A reply is a unit that would not exist without the earlier words
A unit SHALL reply to earlier words when it would not exist without them: an answer, a dodge, a rebuttal, a challenge, a follow-up question and an acceptance all count. Talk about the same subject alone SHALL NOT count. Words far back SHALL count only when the unit clearly points back at them (a quote, 「你剛剛說」, a direct rebuttal).

#### Scenario: A dodge is a reply
- **WHEN** a candidate is asked where a procedure failed and talks about something else in the turn where he answers
- **THEN** his units reply to that question

#### Scenario: A challenge to an answer
- **WHEN** the asker says 「你剛剛的回答真的跟我的問題有搭嗎？這沒有回答問題啊。」 after the answer
- **THEN** the unit replies to the answer

#### Scenario: Words far back
- **WHEN** a candidate talks about housing, and the rival talked about housing twenty turns before, and the candidate does not quote or name those words
- **THEN** the unit does not reply to the rival's unit

### Requirement: A reply points at the sentences that it answers
A reply SHALL point as exactly as it can: when one unit of the other side holds several questions or several accusations, the reply SHALL point at the one or the ones that it speaks to. The system SHALL save, for each reply, the unit that is replied to and the positions of the replied-to sentences in its text. When it is the turn of a speaker to answer and his words speak to none of the questions, the reply SHALL list each question that he was to answer.

#### Scenario: Three questions in one unit
- **WHEN** a unit asks three questions and a unit of the other side answers only the second
- **THEN** the saved reply holds the question unit and the position of the second question in its text

#### Scenario: One answer to nine quotes
- **WHEN** a candidate says that he cannot explain nine quoted lines one by one
- **THEN** that unit replies to each of the nine units

### Requirement: A unit asks only when it wants an answer
A unit SHALL have `asks` when the other side can give an answer to it (a fact, a reason, a plan or a position), also when the tone is hostile. A unit that only uses a question to accuse, and does not wait for an answer, SHALL NOT have `asks`.

#### Scenario: A hostile question
- **WHEN** a candidate says 「你有沒有親自去看過這些受害者的家屬？」
- **THEN** the unit has `asks`

#### Scenario: Who said this
- **WHEN** a candidate says 「雙城論壇是滲透的破口，這句話是誰說的？」
- **THEN** the unit has no `asks`, and no verdict is made for it

### Requirement: Procedure words are not replies
A unit that only runs the procedure (it gives the floor to the next speaker, tells the time, states a rule or thanks someone) SHALL reply to nothing and SHALL NOT ask.

#### Scenario: The moderator hands over
- **WHEN** the moderator says 「謝謝，接下來請二號候選人回答，時間一分半」 after an answer
- **THEN** the unit has no reply and no `asks`, and it is not drawn as a reply to the answer

### Requirement: The prompt states principles only
The prompt of the link request SHALL describe what a reply, a question and a setup are in general terms, and SHALL NOT hold an example from one debate or a rule for one debate format. The owner judges the result by reading the graphs of the points; the system SHALL NOT use a score as the standard.

#### Scenario: Another debate format
- **WHEN** a debate of three candidates with media questions is analyzed with the same prompt as a debate of two candidates with cross-examination
- **THEN** no part of the prompt names a format, a round or a speaker of either debate

### Requirement: The links come from one request for each turn
For each turn of each speaker, the system SHALL send one request to the exchange model. The request SHALL hold the whole transcript, marked for the cache of the provider, and SHALL name the turn. The answer SHALL give the three parts for each unit of the turn. The system SHALL send the first request alone and the others together, and SHALL save the links of a turn when that turn is done.

#### Scenario: Continue after a stop
- **WHEN** the analysis stops after 40 of 89 turns and the user continues
- **THEN** only the other 49 turns are sent

### Requirement: The answer of the exchange model is checked
The system SHALL accept an answer only when it gives each unit of the turn once and in order. For each unit, `asks` SHALL be true or false, `replies` SHALL point at earlier words of another speaker, and `setup` SHALL point at a later unit of the same turn or be empty. When the answer does not pass, the system SHALL tell the model what is wrong and ask once more.

#### Scenario: A second request
- **WHEN** the first answer merges two units of the turn
- **THEN** the system sends the answer back with the reason and uses the second answer when it passes

### Requirement: The valid parts of a checked answer are kept
After the second request, a part that still does not pass SHALL NOT be used, and the valid parts SHALL be kept. When neither answer gives the units of the turn once and in order, the units of the turn SHALL have no link.

#### Scenario: A reply that points at the speaker's own unit
- **WHEN** the model says that a unit replies to an earlier unit of the same speaker and to a unit of the rival, also at the second request
- **THEN** the unit keeps the reply to the rival's unit, and the other units of the turn keep their links

### Requirement: The model does not cut or merge units
The units of the unit step SHALL stay as they are. A unit that replies to several units at once SHALL point at each of them.

#### Scenario: A media question with four parts
- **WHEN** a media asker asks in one unit about commuting, child care, the care of elders and weekends
- **THEN** the unit stays one unit with `asks`, and each answer unit of the candidates replies to it at the part that it answers

### Requirement: A reply is a response or a reaction
The system SHALL compute from the links whether a unit that replies to something is a response or a reaction: it SHALL be a reaction when each unit that it replies to is itself a reply and not a question, and a response in the other cases. A unit that replies to nothing SHALL be neither. The system SHALL use this only to choose the evidence of a verdict and the units that get a reaction kind. No page and no download SHALL show a role tag (問, 攻擊, 鋪陳, 回應, 反應) for a unit.

#### Scenario: A second answer after a reaction
- **WHEN** the asker says that the answer did not answer the question, and the other candidate then replies to that unit
- **THEN** the unit of the asker is a reaction, and the second answer is a reaction to it and is under the question in the graph

#### Scenario: An attack nobody answers
- **WHEN** a candidate criticizes the other in a closing statement and nobody replies to that unit
- **THEN** the unit is neither a response nor a reaction and is in no track

#### Scenario: No tag on the pages
- **WHEN** the user reads the graph of a point, the explore page or the unit list
- **THEN** no unit shows 問, 攻擊, 鋪陳, 回應 or 反應 as a tag

### Requirement: The units that reply to each other form tracks
The system SHALL compute tracks from the links. A unit SHALL join the track of the unit that it prepares, or else of the units that it replies to directly. A reply is direct when the speaker of the replied-to unit did not speak again between the two units. A track SHALL hold a question or a reply; a question that nobody replies to SHALL be a track of one unit.

#### Scenario: Question, answer, challenge
- **WHEN** A asks, B answers in the next turn, and A challenges the answer in the turn after that
- **THEN** the three units are one track

#### Scenario: A question nobody answers
- **WHEN** a candidate asks a question and nobody replies to it
- **THEN** the question is a track of one unit

### Requirement: Pointing back does not join two tracks
A question whose replies all point back past a later turn of the replied-to speaker SHALL start a track of its own. A unit that does not ask and only points back SHALL join the track of the latest unit that it points back at.

#### Scenario: Pointing back does not join two tracks
- **WHEN** in a closing statement a candidate asks a new question and quotes an answer that the rival gave an hour before, and the rival spoke many times in between
- **THEN** the new question starts a new track, and the old track is not joined to it

#### Scenario: A late answer
- **WHEN** a candidate answers, in a later section, a question from an hour before, and does not ask anything
- **THEN** the unit joins the track of that question

### Requirement: Every reader uses the links
The questions that are judged, the units that are the evidence of a verdict, the reactions that get a kind, the tracks, the graph of a discussion point, and the lines of the explore page SHALL all be computed from the saved links when the run is read. The system SHALL NOT save or compute a second structure for any of them.

#### Scenario: A verdict and its units
- **WHEN** a question has a verdict for a candidate
- **THEN** the units of that candidate that respond under the question exist, and the question is shown with them wherever the verdict is shown

### Requirement: Without the exchange model the links come from the turn order
In mock mode or without an OpenRouter key, the system SHALL send no request and SHALL give simple links from the order of the turns and the categories, so that the app can be tried: a unit with a question mark asks, and the other units of the next candidate who speaks reply to it; a later unit of a candidate with the category defense replies to the latest unit with the category attack on that candidate.

#### Scenario: The sample has only statements
- **WHEN** the owner analyzes the sample, which has no question, in mock mode
- **THEN** an attack on a candidate and the later defense of that candidate are linked

#### Scenario: Mock mode
- **WHEN** the owner runs an analysis in mock mode
- **THEN** no request is sent to the exchange model, and the results show points

### Requirement: The exchange pass is disclosed and estimated
The note that tells the user what is sent to OpenRouter SHALL name the step that finds the exchanges. When an exchange model is used, the card of the analysis step SHALL give an estimate of the exchange step after the Jev estimate. The estimate SHALL count one request for each turn of every speaker and SHALL include the discussion point request (see `discussion-points`).

#### Scenario: Disclosure
- **WHEN** the user reads the note about external processing on the home page
- **THEN** it names the step that finds who asks, who responds and who reacts

#### Scenario: Estimate
- **WHEN** the exchange model is the default Claude Haiku 5.5 and the analysis step is open for a debate of about 29,000 characters and 89 turns
- **THEN** the card says 「找交鋒粗估約 …」 with a cost of about US$0.13

### Requirement: The downloads give the links of each unit
The downloaded CSV and JSON SHALL give, for each unit, whether it asks for an answer, the units that it replies to, and the kind of a reaction. They SHALL NOT have a speech act, a parent, a link kind or a role tag.

#### Scenario: CSV
- **WHEN** the user downloads the CSV of an analysis with links
- **THEN** each row has the columns `asks`, `points_at` (unit ids joined with a space) and `reaction`, and no column `exchange_role`
