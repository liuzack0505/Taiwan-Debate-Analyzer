# Design

## Context

The analysis step builds "sentence units" from the cues and the speaker marks with a versioned builder in `segment.ts` (`buildSentences`, `CURRENT_UNITS = 3`: end at 。？！ or a speaker change, merge units under 10 characters). A saved analysis records `units` and any data needed to rebuild them (version 2 saved Jev's per-cue `ends`), so the page and the server rebuild the same ids. Jev classifies each unit with 4 units of context before and 2 after, and a second pass links each defense to an earlier attack (`link()`). Corrections are saved apart from the model's labels (`edits`, `withEdits`). OpenRouter is already used for the candidate search and the policy summary (chat requests with validation and retries). `segment.ts` already has `turns()` and the moderator id `mod`. See proposal.md for why.

A real test set exists: the ETtoday text record of the 2026 Taipei debate (65 rows, about 27,000 characters, 118 question marks), with rows labeled by role (提問, 回答, 追問, 再答) and stage. It shows the cases the design must handle: a question turn with a claim and two questions; a follow-up that comments on an answer and then asks two new questions; a media question with five question marks for one ask; a media question with four separate asks, where the answerer says he will answer only part.

## Goals / Non-Goals

**Goals:**
- One unit for everything: classification, links, chains, judgments, the list, the statistics, the bundle and the teleprompter.
- Fit the existing versioned-unit mechanism, so old analyses keep working with no migration.
- Judge questions and replies at the unit level, but still catch a complete dodge.

**Non-Goals:**
- Editing unit boundaries by hand (labels would lose their unit); a later change can add it.
- Rewriting units as self-contained propositions for a news search.
- Reading roles or sections from a reference transcript (the user decided against it); the ETtoday labels are used only as test data.

## Decisions

**1. Units are version 4 of the analysis units.**
`CURRENT_UNITS` becomes 4. The version 3 rule still cuts the starting sentences. A version 4 analysis saves `groups`: for each turn, the unit boundaries as cue indexes. `buildSentences(..., { version: 4, groups })` rebuilds the units from the sentences and the groups, in the browser and on the server, with ids from the first cue as today. Everything that already takes "sentences" (list, stats, attacks, policy inputs, export, bundle, public stage) gets units with no new type: a unit is a `Sentence` record with a longer text.
*Alternative:* a new `Unit` type next to `Sentence`. It would touch every consumer twice for no gain; the existing record already means "the unit Jev classifies".

**2. Units are made per turn by the chat model, not by Jev.**
One OpenRouter request per turn (the same client and retry rules as the policy summary; the model is `SPLIT_MODEL`, default `anthropic/claude-haiku-5.5`). The prompt numbers the turn's cues and sentences and asks for groups as lists of cue ranges, with the rules: one move per unit (one question with its facets, one claim, one answer); split a question only when the answerer could answer its parts one by one; split a sentence only at a cue boundary; never change text. The server checks that the ranges cover the turn's cues once and in order, retries once with the reason, and then falls back to the turn's sentences. Units under `MIN_UNIT_CHARS` merge as today. Turns are batched with the same concurrency as the summary job. The grouping is saved before classification starts, so cancel and continue never split a turn twice.
*Alternative:* Jev yes/no per cue boundary ("does a new unit start here?"). Version 2 did that for sentence ends and was replaced by a fixed rule; a boundary also depends on the whole turn (is this the second ask or a facet of the first?), which a per-boundary question with local context sees badly. The evaluation in tasks compares against the sentence baseline.

**3. Every Jev question runs on units.**
Pass 1 (classify, per unit, context 4 before and 2 after as now): `function`, `topic`, `target`, `defense_type`, `speech_act`. Pass 2 (as now): defense to attack links. Pass 3 (per candidate unit): `replies_to`, with the last 6 units by other speakers plus the last 24 question or attack units by other speakers plus `none` as options; below `LINK_MIN_CONFIDENCE` counts as none. Moderator and media units are parents only. Pass 4 (reply judgments): for each question unit Q and each candidate R other than its speaker, the reply window is R's first turn after Q and before Q's speaker speaks again, plus R's units whose parent is Q; if R has such a reply, ask `answered` and, if not `full`, `non_reply_type` in the same request (Q's text, the reply window cut to about 1,200 characters, start and end). Pass 5 (follow-ups): for each unit whose parent is in a reply window of a question by the same speaker, ask `follow_up`. Results are saved after each batch (`replies`, `judgments`, `followUps` in `analysis.json`), so cancel, failure and continue work as they do now.
*Why the reply window and not only links:* a full dodge has no unit that links to the question, so the window is what makes it visible.
*Found in implementation:* the asker's own continuing turn (more facets, or the next question in the same turn) must not end the window, and a moderator's handover ("請乙回答") must not end it either; so the window ends only when the asker speaks after someone else has, and for a moderator or media asker only at their next question. Several questions in one asker turn share one window. Moderator and media units are not classified, so they count as questions by `？` or 「請問」. The questions judged are those in question and cross-examination sections plus those someone replied to (a rhetorical question in a statement is not judged against the next statement).

**4. `non_reply_type` has twelve values, taken from Bull's typology.**
`ignore_question`, `acknowledge_only`, `question_the_question`, `attack_question`, `attack_questioner`, `decline`, `political_point`, `incomplete_reply`, `repeat_previous`, `already_answered`, `apologise`, `literalism`, with English criteria for Jev. The list comes from a secondary source (a university course blog citing Bull and Mayer 1993, which says "eleven" once and lists twelve); the paper could not be read. A task checks it against the paper before the criteria are final.
*Checked against the paper (the authors' text of Bull and Mayer 1993, given by the user):* it has 11 superordinate categories (30 subcategories), exactly our first eleven in the same order; `literalism` is not in it and is kept as a later addition. The paper changed three things here: (1) a response is coded as a reply (the information asked for is given), a non-reply (part or none of it is given) or an answer by implication, so `answered` is `reply` / `implicit` / `none`, a partial answer is a non-reply of type `incomplete_reply`, and only `none` gets a type; (2) one non-reply can be coded in several categories, but we ask only for the main one, because one Jev choice question returns one answer (several would need 12 yes/no questions per answer); (3) the paper studies interviews, where the interviewer and the opposition are different people, so the criteria say that in cross-examination an attack on the rival who asked is `attack_questioner`, and `political_point` covers attacks on other opponents. The paper is not stored in the repository.

**5. Sections are marks, like speakers.**
`speakers.json` gets `sections: [{ from, to, kind }]` over cue indexes. The user classifies each turn; the system does not guess. The speaker step lists every turn (time, speaker, first words) with a kind select that starts unclassified. Neighbouring turns of one kind are saved as one section through the same path as marks; unclassified turns are not saved, so the saved sections can have gaps. The analysis reads a gap as a statement, and no sections means everything is a statement. One speaker's turn can run over two stages when no one speaks between them (an opening statement followed by the first cross-examination question), so the user can split a row at one of its sentences; the split points are saved as `breaks` (cue indexes) next to the sections, so a split stays after a reload even when it is not classified. Changing only the breaks does not discard an analysis, because the analysis does not read them. Reference role labels are not read.
*Changed after implementation (2026-11-05):* the first version guessed the sections from the order of speakers (a moderator turn with a question starts a question round; three or more alternating candidate turns with no moderator turn between them are cross-examination; the rest are statements). On the whole ETtoday debate it was wrong for 4 of 52 turns: the text has no moderator line between 蔣萬安's opening statement and his first cross-examination question, or between the last media answer and the closing statements, so the opening was called cross-examination and both closings a question round. The order of speakers does not show where a stage starts, so the user decided to drop the guess and classify the turns by hand.

**6. Chains are computed, never stored.**
`replies_to` (with corrections) is the only stored link. A unit has at most one parent, so the links form a forest; a chain is one tree (root first, branches kept, id from the root unit id). A shared function returns all chains and "the chain of unit X". The page and the public site use it.

**7. Edits.**
`LabelEdit` gets `speechAct`, `repliesTo` (an earlier unit by another speaker, or `none`) and `followUp`. Judgment edits (`answered`, `nonReply`) are keyed by `<question unit id>:<candidate id>`. Same file and rules as today (known values only, equal to the model means not kept). The parser accepts and drops a legacy `hasEvidence`.

**8. Pages.**
The list shows units (`SentenceList` keeps its name); the evidence column becomes the speech-act column. `Stats.svelte` gets a section filter and counts units. A new `Exchanges` component shows the counts per candidate and section. *Changed 2026-11-06:* the chain list in it (units grouped by speaker, judgments per candidate on question units, follow-up kinds, parent selects, seek) was taken out at the user's request, because how to show chains needs its own discussion; the saved judgments, follow-ups and parents and the API to change them stay, and the public chain card on the teleprompter stays. The public stage scrolls units, its card shows the speech act and the judgments, and a new `ChainCard` shows the whole chain of the hovered, focused or tapped unit with a play button on each step; a tap outside closes it.

**9. Bundle version 2.**
New bundles hold the units (as today's sentence records), `speechAct`, `repliesTo` and `followUp` on each unit, `sections`, and `judgments` keyed by question and candidate, with corrections applied; no evidence or promise. The public loader reads versions 1 and 2. The policy summary loses its two prompt marks; its inputs are units, so a summary made before a re-run is out of date as today.

**10. Mock mode.**
Mock units are the fallback (one per sentence). The mock classifier answers `speech_act` by `？` and question words; mock passes set `replies_to` to the last question unit by another speaker, `answered` by word overlap and a fixed `non_reply_type`, so tests and demos work without keys.

## Risks / Trade-offs

- [The chat model splits units badly or differently each run] → The split is saved once and reused; coverage is checked; the fallback keeps the run going; the evaluation on the ETtoday set measures boundary quality before release.
- [Unit counts are not comparable with old sentence counts] → Old analyses keep their version and labels; the stats say "units"; a re-run is needed to compare.
- [Long units make the teleprompter jump and the composition counts uneven] → Accepted; units are the meaning-sized pieces. Counting by length can be added later.
- [Twelve options are too many for one Jev question] → The two-step split in Decision 4.
- [Wrong parents give wrong chains] → The user can change a parent; low-confidence links become none; one parent per unit means trees never merge.
- [More requests and a longer run] → One chat request per turn, one Jev request per candidate unit for parents, and one per question and replying candidate; all batched like the existing passes.
- [The category list is from a secondary source] → A task checks it against the paper.
- [Bull studied interviews, not debates] → Judgments are shown side by side for question rounds and cross-examination.

## Splitter Measurement (2026-11-05)

`scripts/measure-units.ts` compares the cut points (not the first unit of a turn) with the hand split of five ETtoday turns (rows 15, 16, 17, 52, 55; 16 gold cuts). The cues are made by cutting after each punctuation mark, as cloud recognition does.

| Splitter | Precision | Recall | F1 | Fallbacks |
| --- | --- | --- | --- | --- |
| One unit per sentence (version 3) | 0.25 | 0.88 | 0.39 | - |
| `google/gemini-2.5-flash` | 0.33 | 0.88 | 0.47 | 0 |
| `deepseek/deepseek-chat-v3.1` | 0.33 | 0.94 | 0.49 | 0 |
| `qwen/qwen3-235b-a22b-2507` | 0.31 | 1.00 | 0.48 | 0 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` (current default) | - | - | - | 5 of 5 (HTTP 429) |

Findings:
- Every model beats the sentence baseline, but only by about 0.1 F1. The models cut about three times more often than the hand split, and recall is high, so the error is over-splitting.
- The models put the background of a question in a separate unit (SET row 55: seven units for the first question, the hand split has one) and cut the facets of one question apart (TVBS row 52: nine units, the hand split has two). This is against the facet rule in the prompt.
- In an answer (row 16), the models cut each step of one argument. Some of these cuts are defensible, so a part of the low precision comes from the strict exact-cut score.
- The free default model always fails with HTTP 429 from its provider, so with the current default every turn falls back to one unit per sentence.
- Five turns are too few to tune the prompt on without overfitting; a prompt change needs more hand-split turns to check it.

Second measurement (same day), against Claude's split of the whole debate (`claudeSplit`: 52 turns including the moderator, the opening and closing statements, 301 units, 249 cuts), accepted by the user as the reference (`--gold claude`):

| Splitter | Precision | Recall | F1 | Units (reference 301) | Fallbacks |
| --- | --- | --- | --- | --- | --- |
| One unit per sentence (version 3) | 0.34 | 0.93 | 0.50 | 732 | - |
| `google/gemini-2.5-flash` | 0.54 | 0.91 | 0.68 | 467 | 2 of 52 |
| `deepseek/deepseek-chat-v3.1` | 0.52 | 0.91 | 0.66 | 487 | 0 |
| `qwen/qwen3-235b-a22b-2507` | 0.45 | 0.80 | 0.57 | 500 | 0 |

- The models still over-split, mostly in cross-examination (reference 141 units; the models make 255 to 284). In the long opening and closing statements they are close to the reference (85 units; Gemini 105, Qwen 88).
- Gemini and DeepSeek are close; Qwen is lower on both precision and recall. Gemini fell back to sentences on two turns (rows 30 and 35).
- Repeated three more times per model (four runs each, same reference): Gemini F1 0.68 / 0.68 / 0.68 / 0.68 (fallbacks 2, 0, 1, 2 turns), DeepSeek 0.66 / 0.61 / 0.63 / 0.64 (no fallbacks), Qwen 0.57 / 0.58 / 0.56 / 0.58 (fallbacks 0, 1, 0, 0). Gemini is the best and the most stable; DeepSeek varies by about 0.05 between runs; Qwen is clearly lower. All three keep precision near 0.5, so the over-splitting is the same in every run.
- Newer models, three runs each (same reference; the script asks one turn at a time):

| Splitter | F1 per run | Mean F1 | Precision | Recall | Units | Fallback turns | Time per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `deepseek/deepseek-v4.1-flash` | 0.75 / 0.73 / 0.77 | 0.75 | 0.65–0.69 | 0.84–0.87 | 366–375 | 3, 3, 0 (rows 23, 33, 44, 52, 55) | 24–59 min |
| `qwen/qwen3.8-flash` | 0.76 / 0.73 / 0.75 | 0.75 | 0.64–0.67 | 0.85–0.88 | 374–382 | 0 | about 60 min |
| `anthropic/claude-haiku-5.5` | 0.72 / 0.72 / 0.74 | 0.73 | 0.61–0.63 | 0.88–0.89 | 396–416 | 0 | about 5 min |

  All three beat the older models (best before: Gemini 2.5 Flash, 0.68), mainly by cutting less (precision 0.61–0.69 against about 0.5). DeepSeek V4.1 Flash and Qwen3.8 Flash reason for a long time per turn; DeepSeek fell back on the two media questions in two of three runs. Haiku is a little lower but about ten times faster and has no fallbacks. Haiku is a Claude model and the reference is Claude's split, so its score may be helped by a shared style; it still scores below the other two.
- Prompt change 1 (2026-11-05), a rule for answers: one point with its reasons, examples, numbers and conclusion is one unit; cut only where the speaker moves to another point or policy, or from defending to attacking (the example in the prompt is made up, not from the debate). Haiku 5.5, three runs: F1 0.78 / 0.78 / 0.78 (before 0.72 / 0.72 / 0.74), precision 0.75-0.77 (before 0.61-0.63), recall 0.80-0.82 (before 0.88-0.89), no fallbacks, 317 units on average (before 408; reference 301). Answers went from 184 to 135 units (reference 120) and questions from 100 to 79 (reference 69), but the opening and closing statements now have fewer units than the reference (74 against 83), so the rule also joins some separate points in long statements.
- The model's units pass through the merge of short units, the reference does not, so a few reference cuts after very short greetings ("歡迎。") cannot be matched by any splitter.

## Migration Plan

No data migration. Versions 1 to 3 open as before with the new parts not analyzed. A re-run uses version 4. Rollback: old code cannot rebuild version 4 units and its edits parser rejects the new keys, so version 4 analyses must be re-run after a rollback.

## Open Questions

- The Chinese labels of the speech acts, the twelve non-reply types and the follow-up kinds. They can be set during implementation without changing the specs.
- ~~The chat model for unit splitting.~~ Decided 2026-11-05 from the measurements above: `anthropic/claude-haiku-5.5` by default, set with its own `SPLIT_MODEL` (no longer `SUMMARY_MODEL`, so the summary and the candidate search keep their models). Qwen3.8 Flash scored 0.02 higher but costs about three times as much and is about eight times slower per turn.
