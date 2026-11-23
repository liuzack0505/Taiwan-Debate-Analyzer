# Design

## Context

See proposal.md for the motivation. Today step 4 saves four reply structures in `analysis.json` (`hostActs`, `replies`, `points`, and the reply windows that are computed from rounds), and `shared/exchanges.ts` computes rounds, link kinds and windows from them. The page, the server, the bundle and the public site all read through `exchangeView(...)`, `effParent(...)` and `pointChains(...)`.

The first version of this change saved one role for each unit (opens, context, responds, reacts, none). That exchange pass was measured as an experiment on the TVBS debate (`scripts/measure-exchanges.ts`, answer set `test/fixtures/tvbs-exchanges-2026.json`, 89 turns, Claude Haiku 5.5, US$0.12, 196 s, no turn failed the check):

| Item | Today | Exchange pass |
|---|---|---|
| Real questions found | 22 / 22 | 22 / 22 |
| Judged "questions" that are not questions | 27 | 7 |
| A response finds its opener (recall / precision) | 0.84 / 0.77 | 0.78 / 0.83 |
| Reactions (recall / precision) | 0.48 / 0.78 | 0.73 / 0.93 |
| Verdict evidence is the right text (precision / recall) | 0.51 / 0.91 | 0.94 / 0.75 |
| Verdicts right (Jev, three options, with recheck) | 22 / 27 | 21 / 27 |

After the change, the same measurement with the code of the app (2026-11-16, four runs, US$0.12 each, 170 to 200 s). The model gives other answers on each run:

| Item | Experiment | Four app runs (range) | Mean |
|---|---|---|---|
| Responses, recall | 0.78 | 0.76 – 0.85 | 0.81 |
| Responses, precision | 0.83 | 0.83 – 0.89 | 0.85 |
| Reactions, recall | 0.73 | 0.62 – 0.85 | 0.71 |
| Reactions, precision | 0.93 | 0.77 – 0.96 | 0.89 |
| Verdict evidence, precision | 0.94 | 0.84 – 0.96 | 0.92 |
| Verdict evidence, recall | 0.75 | 0.79 – 0.82 | 0.80 |
| Judged "questions" that are not questions | 7 | 8 – 10 | 9 |

Questions found: 22 / 22 in the first run. Verdicts with the new `answered` wording: 20 and 21 of 27 in two runs. In one of the four runs, one unit of one turn failed the check twice (a response that pointed at the speaker's own words). The rule of the owner for "not worse": the mean is within 0.05 of the experiment, or the experiment is inside the range. Every row passes. Reaction recall moves by 0.23 between runs, so the reaction tags of one analysis are less stable than the responses.

The owner accepted these numbers on 2026-11-15: the change does not make the verdicts more accurate, it makes the structure consistent.

### Revision: links, issue points and the graph (2026-11-21, accepted 2026-11-22)

The owner then read the 討論點 tab and asked for three things: prompts that state general principles and are not written for one debate; each point drawn as a tree or graph, where a unit whose questions are answered by different units has several units below it, a reply to two units is connected to both, and a pointer on a line marks the answered sentences; and the owner's own reading as the only standard (no score). The roles could not hold "this unit replies to these two units, at these sentences", so the saved structure became one link for each unit (D1). The tables above describe the roles pass and are kept as history; the link pass has no score.

What was tried for the points, on the TVBS debate and on a second debate of three candidates (the owner's check: the points are divided cleanly, and the graph of a point shows how the matter was argued):

| Method | Result |
|---|---|
| One point for each track, the model gives only the title | Tracks often hold several matters; long mixed points |
| One point for each top question | Many points of one question; one matter is spread over several points |
| One request divides all the tracks by matter (issue points) | Used. First try made a 「結辯」 point and a point of 26 units; two prompt rules fixed that; a third rule puts the unanswered questions in the point of their matter |
| More prompt rules against mixed points | Worse; reverted |
| A second turn where the model reviews its own points | Not better (one-question points came back); not used |
| Two steps: list the matters, then place each unit | Cleaner on the second debate, worse on TVBS (large mixed points, untitled points); not used |

Known limits that the owner accepted on 2026-11-22: a few points still mix two matters, because one unit often speaks about two or three things and the replies pull them together (the graph still shows which words each box refers to); and the division changes between runs of the same links (23 to 36 points for TVBS in four runs), because the request sends no temperature. A saved analysis does not change.

## Goals / Non-Goals

**Goals:**
- One saved structure (the link of each unit) from which every reader computes the same tracks, evidence and graphs.
- Prompts that state principles and fit any debate format.
- A point that a person can read: one matter, with who raised it, how the other side replied and how they went on.
- Fewer moving parts in step 4: no host-act pass, no rounds, no reply windows, no point corrections.

**Non-Goals:**
- No better verdict accuracy. Jev and the recheck model stay the judges, with the three options.
- No cutting of units by the exchange model, and no change to step 3.
- No compatibility with runs saved before this change (AGENT.md). The owner analyzes again.
- No page control to correct a link or a point.
- No score for the links or the points. The owner reads the graphs.

## Decisions

### D1. The saved structure is `links`
`analysis.json` gets `links: [unitId, UnitLink][]` with `UnitLink = { asks?: boolean; replies?: { unit: string; spans: [number, number][] }[]; setup?: string }`. `replies` holds the earlier units of other speakers that the unit speaks to, each with the positions (in the text of that unit) of the sentences that are replied to; an empty `spans` means the whole unit. `setup` is a later unit of the same turn. The fields `hostActs`, the old `replies` (one parent), `followUps`, `sections` and the `roles` of the first version go away; `judgments` and `points` stay; the reaction kinds are saved as `reactions`.

The model speaks in cue numbers (the transcript marks each cue as `⟨1012⟩`), so a reply can name one sentence of a long unit. The server maps each cue to its unit and to the sentence around the cue (back and forward to strong punctuation) when it checks the answer, so nothing outside `server/exchanges.ts` knows about cues.

*Alternative:* one role for each unit (the first version). Rejected after the owner's review: a role cannot say that a unit replies to two units, or which sentence it answers, and "opens" against "responds" was a rule that the prompt had to explain with examples.

### D2. The check of a turn keeps what is valid
An answer must give the units of the turn once and in order (no cut, no merge); otherwise the whole answer is refused. Inside that, each part is checked alone: `asks` is true or false; `replies` are cue numbers before the unit, in a unit of another speaker; `setup` is a cue of a later unit of the same turn. One retry with the reasons. After it, the valid parts of the last structurally valid answer are used and the wrong parts are dropped; when no answer was structurally valid, the units of the turn have no link. `meta.exchangeFailed` keeps the turns with a unit whose part had the wrong form (D5a).

`exchangeView` checks the links again when it reads them (a reply must point at an earlier unit of another speaker, a setup at a later unit of the same speaker), so the links cannot make a loop.

### D3. What is computed from the links
- Kind of a reply (`replyKind`): a unit with replies is a reaction when every unit that it replies to is itself a reply and not a question, else a response. A unit that replies to nothing has no kind. The kind is used by the analysis only; no page shows it (D3a).
- Questions: the units with `asks`.
- Verdict evidence: for a question and each candidate other than its speaker, the units of that candidate that are responses and are below the question in the links (they reply to it, or to a unit below it), in time order. The key stays `question:candidate`. No units, no verdict.
- Reactions that get a kind: candidate units that are reactions. Jev reads the units that the reaction replies to, and the first unit that the first of them replies to.
- The question that a reply line answers (for the verdict on a line): the unit above, or the nearest question of another speaker above it.
- Replies of an attack (attack panel): the units below the attack unit that the attacked candidate said.
- Tracks: a unit joins the track of the unit that it prepares, else of the units that it replies to directly (the replied-to speaker did not speak again in between). A question that only points back starts its own track; a unit that does not ask and only points back joins the track of the latest unit that it points back at. A track needs a question or a reply. A question that nobody answers is a track of one unit. Pointing back does not join two tracks; the graph shows it with a button (D4c).

### D3a. No role tag is shown
The first graphs showed a tag on each box: 問, 攻擊, 鋪陳, 回應 or 反應, computed from the links (`tagOf`). The owner asked how the tag was decided and then said that it is ambiguous for a reader: a unit that replies and asks a new question showed only 回應, an accusation that nobody picked up had no tag, and 攻擊 here did not mean the same as the category 攻擊 of the unit list. The tags were removed: no chip on a box of the graph, on a row of the explore panel or on the line card (its arrow always says 「↓ 回應」), no 交鋒 column in the unit list, no `exchange_role` column in the CSV. `tagOf`, `RoleTag`, `ROLE_TAG_LABELS` and `ROLE_LABELS` are deleted. The view keeps `replyKind(id)` (`'response' | 'reaction' | null`) because the analysis needs it: the responses under a question are the evidence of its verdict, and the reactions get a kind. The reader sees the structure from the lines, the verdict menu on a question box, and the verdict or reaction kind on a line.

*Alternative:* keep the tags and explain them in the hint. Not chosen: five words with rules of precedence are more to learn than the lines already say.

### D4. Points are divided by matter in one request
The request (`issuePoints`) gets every track: each unit as `id speaker｜text` (a long text is cut to its start and end) with the units that it replies to. The answer is `{"points":[{"title","units":[…]}]}`. The prompt gives principles: a point is one argued matter; divide a track that holds several matters and join tracks on one matter; no broad theme; divide by matter and not by phase (no 「結辯」 point); a point of fifteen units or more is usually two or three matters; a unit goes in two points only when it speaks about two matters; a track of one unit (a question nobody answered) goes to the point of its matter, else it is its own point; procedure words go with the words around them; every unit is in a point; a title names the argued matter in fifteen characters or less.

The check: a title, known units, every sent unit in a point. One retry with the reasons; the answer that leaves the fewest units out is used. Then:
- a unit left out goes to the point of a unit that it replies to or that replies to it; the units of one track that are still left are a point of their own (title: the first words);
- `withContext`: a point also gets the units that its units reply to directly, when no unit further up the links is in the point;
- a point whose units are all in another point is dropped;
- `cutTitle`: 20 characters at most, and not cut inside an open bracket;
- ids `p1`, `p2`, … in the time order of the first unit.

A point is saved as `{ id, title, units }`. When no answer is usable the analysis fails and continue sends the request again. Without the exchange model: one point for each track (`plainPoints`).

*Alternatives:* see the table in Context. One point for each track needs no division request but mixes matters; a review turn and a two-step request cost more and were not better.

### D4b. The graph of a point
`pointChains(points, view)` makes, for each point, the lines whose two ends are in the point (reply lines with their spans; setup lines, chained in time order to the unit that they prepare), the layer of each unit, and `refs` (replies that go to a unit of another point). A unit whose replied-to units are all outside the point gets a `via` line from the nearest units further up that are in the point.

`stackGraph` joins the units of one turn that reply to the same stacks into one stack (key: the turn and the set of parent stacks), so one turn against one turn is one line. `layoutGraph` puts a stack one layer below the stacks that it replies to, orders a layer by time, centres a stack between the stacks that it is connected to, lays out unconnected groups alone and puts them one below the other, and gives a line that passes several layers its own lane in each of them. `graphPath` draws a line through its lanes and starts the bend below the tallest box of its layer. All four are pure functions in `shared/` with tests.

`TrackGraph.svelte` measures the boxes and draws: the speaker, time and text of each unit; three lines and 「全文」 for a long text; the marked sentences on hover (a folded box starts at the first marked sentence); the verdict or the reaction kind on a line; the verdict menu on the box of the question (not on the answer: one answer can answer two questions); a box width of 340, 300, 270 or 240 px, the widest with which the graph fits the panel; a sideways scroll that opens centred on the first box when the narrowest does not fit.

Measured on the two accepted runs (43 points): no line through a box, no overlapping boxes, no graph wider than a 1120 px panel.

### D4d. One scroll, and a strip for the replied-to words
The graph first had its own box with a maximum height and a vertical scroll, inside a page that also scrolls. The owner reported two problems: the wheel sometimes moved the page and not the graph, and at the last units of a tall point the units that they reply to were out of view (graphs are up to about 3000 px high, so no layout can show both ends on one screen).

- The graph has no vertical scroll (`.tg-scroll` is `overflow-x: auto` only). The page is the only vertical scroller. The sideways scroll stays for a graph that is wider than the panel.
- The list of points is sticky below the site header, so a point can be picked at any depth. Picking a point while the page is scrolled down scrolls back to the start of the point (`pick` in `PointsTab.svelte`).
- The strip `#replied-strip` 「回應的是」 floats at the top of the graph (sticky, no height, so nothing moves when it appears). It shows when the box or line that is pointed at replies to a box that is out of the window: one row for each such box with the speaker, the time and the answered sentences (the start of the text when no sentence is saved), and an arrow up or down. A click scrolls to that box and outlines it for a moment. With a mouse the strip stays about 0.9 s after the pointer leaves the box, and while the pointer is on the strip, so that it can be clicked; with touch it stays until something else is pointed at; Escape closes it. A scroll or a resize checks again which boxes are out of the window.

*Alternatives:* a full-window graph with pan and zoom (as the explore page) was not chosen: the tab sits in a page with other parts, and text boxes need a readable size. Shorter graphs (more folding) cannot bring a reply and a unit said an hour before onto one screen.

### D4c. Referring back
A reply to a unit that is in another point and not in this point is shown as a button 「↖ 回頭提：<title of that point> <time>」 on the box; it selects that point and marks the unit. One button for each stack and other point.

### D5. Order of the passes of step 4
1. Jev classification (category, topic, target, defense type). 2. Recheck of the labels. 3. Link pass (first turn alone, the others together, save after each turn). 4. Point request. 5. Verdicts (Jev) and their recheck. 6. Reaction kinds (Jev) and their recheck.

Progress phases: `classify`, `recheck-labels`, `exchange`, `points`, `answer`, `recheck-answers`, `reaction`, `recheck-reactions`. The button is named 「只重做交鋒分析」 and its mode is `exchanges`; it does passes 3 to 6 again.

### D5a. A turn that fails the check twice
The parts that still fail are not used and the analysis continues. `meta.exchangeFailed` holds `{ turn, speaker, units }` for each such turn; the analysis card shows one line with them and points at 「只重做交鋒分析」. No retry of single turns, no mark on the units, nothing in the bundle (owner, 2026-11-16).

### D6. Corrections
`LabelEdit` keeps `topic`, `target`, `defenseType` (unit keys) and `answered`, `nonReply` (`question:candidate` keys). `speechAct`, `repliesTo`, `followUp`, `points` and `title` are removed and refused by the server. The page had no control for `followUp`.

### D7. Names
Settings: `EXCHANGE_MODEL` (「找交鋒」) and `EXCHANGE_CONCURRENCY` (「同時找交鋒的輪數」) replace `LINK_MODEL` and `LINK_CONCURRENCY`. `meta.exchangeModel` and `meta.modelCost` replace `meta.linkModel` and `meta.linkCost` (the cost also holds the point and the recheck requests). `/api/config` gives `exchanges.model`. The page keeps the word 交鋒 for the pass and for the tag column.

### D8. The transcript for the recheck model
The recheck keeps one line for each unit (`id|speaker|text`) with the section headings; the tags（提問）（背景）（程序）go away with the host acts.

### D9. Jev questions
- The speech-act question and the host question are removed.
- `answered`: the instruction says that `reply` is everything the speaker said in response (it can be from several moments); the `reply` choice also covers a question with several parts when most parts are addressed (owner rule of 2026-11-15). The three options stay.
- The reaction question has three choices: accepts, challenges, re-asks.

### D10. The bundle
`BUNDLE_VERSION` 4: unit labels have no `speechAct`, `repliesTo`, `followUp`; the bundle gets `links` (only the units that ask, reply or are a setup, and only pointers at units of the bundle) and `reactions` (only for units with the tag 反應); `hostQuestions` goes away. The public adapter calls the same `exchangeView`.

### D11. The measurement script
`scripts/measure-exchanges.ts` and `test/fixtures/tvbs-exchanges-2026.json` measure the roles of the first version. The roles are gone, the script does not compile against the links (5 type errors in `npm run check`), and the owner's standard is now the visual check. They were removed (tasks.md 12.3). `scripts/measure-links.ts` and `scripts/measure-points.ts` are removed with their modules.

## Risks / Trade-offs

- [No number says that the links are right] → Decision of the owner: the graphs are read. The check of a turn (D2) refuses what is formally wrong.
- [A few points mix two matters] → Accepted by the owner on 2026-11-22. The boxes and lines still show which words each unit refers to. More prompt rules made it worse.
- [The division into points changes between runs] → A saved analysis is stable; only 「只重做交鋒分析」 or a new analysis divides again.
- [A second answer to a comment that does not ask is a 反應 and is not in the evidence of the verdict] → It is still drawn under the question. When the asker asks again, that unit is a question and the second answer counts for both.
- [A very large point gives a tall graph (about 3,000 px for the largest of TVBS)] → The graph scrolls inside its panel; long units are folded.
- [Verdicts were 21 of 27 against 22 of 27 with the roles pass; not measured again with the links] → Jev and the recheck are unchanged; the evidence is still exactly the responding units.
- [The user cannot correct a wrong link or a wrong point] → Decision of the owner (read-only). The verdict menu stays.
- [Every old run loses its reply results] → The owner analyzes again, or uses 「只重做交鋒分析」 on a run that has labels of the same units.

## Migration Plan

No data migration. After the change the owner opens a run, presses 「重新分析」 (the labels lose the speech act, so a full analysis is the clean path), reads the 討論點 tab, and publishes again.
