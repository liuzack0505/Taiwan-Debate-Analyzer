# Debate analyzer

Analyzes a Taiwanese election platform presentation (政見發表會) from its video, step by step, and publishes the result.

## Language

### Analyses

**Analysis**:
One whole pass over one video, from the source to the policy summary. On screen it is 分析.
_Avoid_: run, job

**Stage**:
One step of an analysis: transcript, speakers, units, classification, summary, in this order. On screen it is a step (步驟).
_Avoid_: phase (a phase is a part of a stage)

**Classification**:
The fourth stage, which gives every candidate unit its label and then finds the exchange.
_Avoid_: analysis (for this stage)

**Phase**:
A part of one stage's work, as its progress shows it.
_Avoid_: stage, pass

**Running stage**:
The stage of an analysis that has work in progress. An analysis has at most one, and while it runs no other stage of that analysis can start, finish, or be saved.

**Stage job**:
The work in progress of a running stage. A user can cancel it, and it fails when the app restarts.
_Avoid_: task, worker

**Model cost**:
What the language-model requests of a stage cost, as the provider reports it, kept with that stage's result.

**Sample**:
The built-in fictional presentation for trying the app. Without a classification key its labels are crude stand-ins. On screen it is 範例資料.
_Avoid_: example

**Reference transcript**:
A transcript the user supplies to improve or replace the speech recognition text. On screen it is 對照逐字稿.

**Collection**:
A user-named group of analyses; an analysis is in at most one. On screen it is 分區.
_Avoid_: group, section

**Publish**:
To copy a finished analysis, results only, to the public read-only site. On screen it is 發佈.

**Published copy**:
What publishing puts on the public site for one analysis.
_Avoid_: example, bundle, sample

### People

**Candidate**:
A person who presents a platform in the event. The app finds the candidates; the user does not type them.

**Ballot number**:
A candidate's number on the ballot (號次), known only when the source states it.
_Avoid_: speaking order, badge

**Host**:
The person who runs the event. On screen it is 主持人.
_Avoid_: moderator

**Media questioner**:
Someone who is not a candidate or the host, usually a journalist who asks questions. The name on screen is 媒體提問人.
_Avoid_: 其他 (as a speaker name), host

**Candidate discovery**:
Finding the candidates and the host from what the video says about itself and from the opening of the transcript.
_Avoid_: candidate search

### Speech

**Cue**:
One timed line of the transcript.
_Avoid_: subtitle, caption

**Mark**:
The note that a given speaker starts at a given cue, set by the user or suggested by the model. On screen it is a turn point (換人點).
_Avoid_: point (alone)

**Segment**:
A range of cues with one speaker, all skipped or all not, as the marks define it.
_Avoid_: turn, unit

**Skipped**:
Marked as left out of the classification; applies to a cue or to a unit. On screen it is 略過.
_Avoid_: trimmed

**Unit**:
A piece of one speaker's turn that carries one meaning; what the classification labels. On screen it is 段.
_Avoid_: sentence (a unit can hold several sentences), segment

**Candidate unit**:
A unit that a candidate speaks. Only these are classified.

**Section**:
A stretch of the event with one format. Its kind is statement (申論), question (提問) or cross-examination (交叉詰問), and the user can change it. On screen it is 段落.
_Avoid_: collection, part

### Turns

**Turn**:
What one speaker says without another speaker in between. On screen it is a round (輪). The word alone is not enough: say which of the six kinds below you mean.
_Avoid_: segment

**Voice turn**:
A stretch of speech that speech recognition gave to one voice, before anyone has named the speaker.

**Speaker turn**:
A turn made of cues. Skipped cues form their own speaker turns.

**Section turn**:
A speaker turn that is not skipped and has text. Section kinds are recorded on these.

**Split turn**:
The non-empty cues that the units stage splits together. A skipped cue ends it.

**Exchange turn**:
A turn made of units; a skipped unit ends it. "第 N 輪" counts these.

**Reply turn**:
A turn made of units after the skipped units are dropped, so "A, skipped, A" is one turn. It decides what counts as a direct reply.
_Avoid_: speaking order

### Classification

**Label**:
The three answers for one unit: category, topic and target, each with a confidence.
_Avoid_: label (for a display name)

**Category**:
What a unit does, in Benoit's functional theory: acclaim (自我宣揚), attack (攻擊), defense (防禦) or other (其他). On screen it is 類別.
_Avoid_: function, role

**Acclaim**:
A unit in which a candidate praises their own policy or character.

**Attack**:
A unit in which a candidate criticizes someone else's policy or character.

**Defense**:
A unit in which a candidate answers criticism of themselves.

**Topic**:
What a unit's claim is about: policy (政策) or character (人格). On screen it is 主題.

**Target**:
Whom a unit criticizes, or whose criticism it answers: another candidate, or someone who is not a candidate (非候選人). Never the speaker.

**Confidence**:
How sure the classifier is of one answer. An answer under the low-confidence threshold is flagged and rechecked. On screen it is 信心.
_Avoid_: sure, unsure

**Recheck**:
A language model's second answer for a low-confidence answer. It becomes the final answer, and the first one is kept beside it. On screen it is 複查.

**Override**:
The user's correction of a unit's category.
_Avoid_: fix, correction

**Edit**:
The user's correction of a unit's topic or target.
_Avoid_: edit (for a change of marks)

**Effective label**:
What a unit counts as after overrides and edits. Every statistic and the policy summary use it.

**Mock mode**:
The app when it sends no paid request to any service (classification, language model, speech recognition), and every stage gives a crude stand-in result. It is for trying the app and testing the pages. On screen it is 模擬模式.
_Avoid_: test mode

### Exchange

**Exchange**:
All the replies, asking units and setups of one analysis taken together: who responds to whom. The phase that finds it is the exchange phase. On screen it is 交鋒.

**Reply**:
The relation from a unit to the earlier words of another speaker that it responds to. On screen it is 回應.
_Avoid_: link, answer, reaction

**Direct reply**:
A reply to the other side's latest reply turn.

**Asking unit**:
A unit that wants an answer from the other side. An accusation phrased as a question is not one.
_Avoid_: question (alone; it is also a section kind)

**Setup**:
A unit that only prepares a later unit in the same speaker's turn. On screen it is 鋪陳.

**Track**:
A question or an attack together with the units that follow it by reply or setup. Tracks are what discussion points are made from. On screen it is 線.
_Avoid_: chain

**Discussion point**:
One disputed matter, with a title and the units of every side that speak about it. A unit can be in two. On screen it is 討論點.
_Avoid_: issue, chain, point (alone)

**Back reference**:
A reply that reaches into another discussion point. On screen it is 回頭提.

### Results

**Speech composition**:
For one candidate, the share of each category in what they said. On screen it is 發言組成.

**Attack matrix**:
The table of who attacks whom, each attack with the target's replies to it. On screen it is 攻擊誰.

**Policy summary**:
For one candidate, a few policy directions, each with the ideas under it. On screen it is 政見摘要.
_Avoid_: conclusion

**Direction**:
A broad policy direction in a candidate's policy summary (政見方向).

**Idea**:
One concrete proposal under a direction, tied to the units it comes from (具體主張).
_Avoid_: claim

**Policy units**:
A candidate's own units with the topic policy and the effective category acclaim or defense; what the policy summary is made from.
_Avoid_: policy sentences

**Stale**:
Made from data that has changed since; said of a policy summary and of a published copy.
