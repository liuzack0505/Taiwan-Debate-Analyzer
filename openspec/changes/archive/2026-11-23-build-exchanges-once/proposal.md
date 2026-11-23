# Proposal

## Why

One real thing happens in a debate: an exchange. Someone asks a question or attacks, the other side responds (or dodges), and the two sides react. Step 4 rebuilds this one thing four times, with four mechanisms that do not see each other: the reply links (one model request for each turn), the discussion points (another model request), the reply window of a question (a rule on turn positions), and the role of a unit together with "is it a question" (rules on rounds, and a Jev label made from six units of context). A verdict is judged on the third, shown in the second, connected by the first and labelled by the fourth, so they disagree: on the TVBS debate 15 of 56 judged questions were in a point without the unit that answered, and 27 of the 49 judged "questions" are not questions (attacks, and challenges such as 「你剛剛的回答真的跟我的問題有搭嗎？」). Each repair so far was a rule that settles one disagreement and makes another. The owner asked to stop adding rules.

## What Changes

- **BREAKING** Step 4 builds the reply structure once. One model request for each turn (every speaker), with the whole transcript cached, gives one link for each unit: `replies` (the earlier words of other speakers that the unit speaks to, down to the sentence), `asks` (it wants the other side to answer) and `setup` (it only prepares a later unit of the same turn). The links come from the content, not from the position of the turn. (The first version of this change saved one role for each unit: opens, context, responds, reacts or none. The owner read the result and asked for prompts that are less specific to one debate and for a point drawn as a graph: a unit whose questions are answered by different units has several units below it, a reply to two units is connected to both, and a line shows which sentences are answered. One role for each unit cannot hold that, so the roles were replaced by the links. Nothing saves a role now.)
- Everything else is computed from the links when the run is read: which units are questions, whether a reply is a response or a reaction, which units are the evidence of a verdict, the tracks (units joined by direct replies), the graph of a point, and the replies of an attack.
- The prompts of the link request and of the point request state general principles only. They hold no example and no rule from one debate, so that they work on a debate of another format (checked on a second debate of three candidates). The standard is the owner's reading of the graphs; there is no score.
- No page shows a role tag (問, 攻擊, 鋪陳, 回應, 反應) for a unit. The owner read the tags that were computed from the links and found them ambiguous for a reader, so they were removed from the graph, the explore page, the unit list and the downloads. The code keeps only the difference between a response and a reaction, because the verdicts need it.
- The graph of a point has no scroll of its own: the page is the only vertical scroller, the list of points stays in view, and a strip at the top of the graph shows the replied-to words when they are out of the window.
- A unit that only runs the procedure (the moderator gives the floor, tells the time) replies to nothing.
- **BREAKING** Removed: the old reply-link pass (one parent for each candidate unit), the rounds and the link kinds made from rounds (答, 追問, 反駁 by turn position), the reply window (the next turn of the candidate), Jev's pass on moderator and media units, and Jev's 提問／陳述 question on candidate units. Section kinds stay for the headings and for the statistics by section; they decide nothing in the analysis, so a debate made only of 申論 works.
- Units are not cut by the model (measured: it made 3 of 9 wanted cuts and 23 unwanted ones). A reply to a unit with several questions points at the sentences that it answers, so the unit does not have to be cut.
- A verdict (有回答, 隱含回答, 沒有回答) is judged by Jev on the question and exactly the units of a candidate that respond below it, then checked again by the recheck model when Jev is not sure, as today. A question that nobody responds to has no verdict. An accusation phrased as a question (「這句話是誰說的？」) does not ask and has no verdict. For a question with several parts, the answer counts when it addresses most of the parts.
- A reaction (a reply to a reply) keeps a kind from Jev: 接受, 質疑 or 再問. 換話題 is no longer a kind.
- **BREAKING** A discussion point is one matter that is argued. One request gets all the tracks (also the questions that nobody answered) and divides their units into points by matter: a track about three matters becomes three points, and two tracks about one matter become one point. A unit can be in two points. A point also gets the units that its units reply to, so no box is without the words that it answers. The separate request that grouped single units is removed.
- **BREAKING** The 討論點 tab of step 4 draws each point as a graph: one box for each unit, one line for each reply, the units of one turn in one stack. A pointer on a line marks the answered sentences in the box above. Long units are folded to three lines. The verdict menu is on the box of the question. A box that refers back to another point has a button to it. The structure is read-only: no checklist of points for a unit, no title field, no 「這不是回應」. The verdict menu and the edits of the unit list (category, topic, target, defense type) stay.
- An answer set for the TVBS debate, keyed to cues (`test/fixtures/tvbs-exchanges-2026.json`), and a script (`scripts/measure-exchanges.ts`) were made for the first version (roles). They did not fit the links and were removed (tasks.md, section 12). The scripts that measured the old reply links and the old points are removed with their modules.

## Capabilities

### New Capabilities
- `exchanges`: the link of each unit, how the analysis finds and checks it, and what is computed from it (tracks, verdict evidence, response or reaction).

### Modified Capabilities
- `reply-chains`: the old reply links, the rounds and the link kinds are replaced by the links of `exchanges`.
- `reply-classification`: which questions are judged and on what evidence; no speech act from Jev; three kinds of reaction.
- `discussion-points`: a point is one argued matter; the points are divided from the tracks by one request; the tab draws a point as a graph; no manual correction of points and links.
- `debate-sections`: section kinds no longer make the reply results out of date.
- `analysis-runs`: the passes of step 4 and what "do the reply passes again" does.
- `confidence-recheck`: the label fields that are rechecked (no speech act).
- `debate-explorer`, `app-shell`, `attack-details`, `analysis-publishing`, `public-site`, `app-settings`: the lines of the explore page, the unit list, the replies of an attack, the published fields, and the names of the settings.

## Impact

- Server: `src/lib/server/analysis.ts` (passes), new `src/lib/server/exchanges.ts` (link prompt, request, check), `reply-links.ts` removed, `discussion-points.ts` rewritten (`issuePoints`), `jev.ts` and `questions.ts` (no host-act pass, no speech-act question, three reaction kinds), `recheck.ts`, `mock.ts` (`mockLinks`), `publish.ts`, `settings.ts`, `estimates.ts`.
- Shared: `src/lib/shared/exchanges.ts` (rounds, link kinds, reply windows and `questionsToJudge` removed; `exchangeView(units, links)`, tracks, `pointChains`), `types.ts` (`UnitLink`, `ReplyLink`), `label-edits.ts`, `explore.ts` (`stackGraph`, `layoutGraph`, `graphPath`), `publish.ts`.
- Client: `app.svelte.ts`, `explore-source.ts`, `export.ts`, `PointsTab.svelte` (read-only), new `TrackGraph.svelte`, `PointPicker.svelte` removed, `SentenceList.svelte`, the explore components, the public site adapter.
- `analysis.json` (`links`) and the published bundle (version 4, `links`) change shape. No compatibility code for old runs (AGENT.md): the owner analyzes again.
- Cost for a debate stays about the same: the link pass (about US$0.12) replaces the old link pass (about US$0.06) and the old point request (about US$0.01); the new point request is about US$0.01.
