# Design

## Context

- The analysis job (`src/lib/server/analysis.ts`) runs five passes on version 4 units: 1 classify (Jev), 2 link each defense to an attack (Jev, `link()`), 3 `replies` (Jev picks a parent from `REPLY_RECENT` recent units and `REPLY_QA` recent questions or attacks), 4 `judgments`, 5 `followUps`. Each pass is saved after every batch and a continued job skips what is saved.
- Host units (moderator `mod`, media `other`) are not classified. `isQuestion` counts a host unit as a question when it has `？` or 請問 (`hostAsks`).
- `experiment.md` section 8 measured a better flow on run `46c98b66` (TVBS / 三立 2026, 361 units) against `test/fixtures/tvbs-links-2026.json`. The measured prompt, checks and rules are in `scripts/measure-links.ts`. That script is the reference for this change: the app must send the same requests and apply the same rules.
- `chat()` in `src/lib/server/speakers.ts` returns only the text, its message content is a string, and it does not read the cost.
- `src/lib/server/unit-split.ts` is the model for a per-turn OpenRouter step: a setting for the model, a concurrency setting, a builder, a validator with one retry, `deps.chatFn` for tests.

## Goals / Non-Goals

**Goals:**
- The measured flow in the app: host acts by Jev, parents by Haiku, kinds by rules.
- Remove stage 2 and derive the replies of an attack from the parents.
- The kinds follow the user's corrections without a new analysis.
- Results of the app code close to the measurement (`scripts/measure-links.ts` runs the app code).

**Non-Goals:**
- No page control to edit a parent (as before; the API accepts it).
- No change to the Jev questions of stages 4 and 5.
- No kind on the public site. The public site shows chains and attack replies only.
- No conversion of old runs (AGENT.md principle). An old `analysis.json` with `links` and no `hostActs` opens, shows no attack replies unless its parents give them, and treats no host unit as a question.

## Decisions

### Pass order and saved data
Order in the job: 1 classify → 2 host acts (`host`) → 3 reply links (`link`) → 4 answer judgments (`answer`) → 5 follow-ups (`followup`). Progress phases have these names. `analysis.json` (version 4) has `hostActs: [unitId, { act, confidence }][]` and `replies: [unitId, parentId | null][]`, and no `links`. `meta` gets `linkModel` (null for the fake) and `linkCost` (US$, the sum of OpenRouter `usage.cost`; Jev returns no cost, so the Jev tokens stay in `meta.tokens` as before).

### Host acts
`buildHostQuestions()` in `questions.ts` has the measured `speech_act` question (question / procedural / context) verbatim. One Jev request per host unit with `speaker`, `context_before` (the `CONTEXT_BEFORE` setting, default 4), `sentence`, `context_after` (`CONTEXT_AFTER`, default 2). The lines and the speaker use role names: 主持人 for `mod`, 媒體提問人 for `other`, the candidate's name for a candidate (as measured). Trimmed units are left out. Batches as in the other passes; continue skips the units with an entry. Mock: `mockHostAct` (a question mark, 請問, or 請…說明/告訴/談談 → question; greetings, thanks, invitations, time and rules → procedural; else context).

*Assumption:* every non-candidate unit that is not trimmed (`mod` and `other`) is a host unit. The app has no separate speaker id for media askers; in the measured run they are `other`, and so is non-debate content that the user did not mark as skipped. Such content gets an act too (most likely procedural or context), which costs almost nothing.

`isQuestion(unit, speechActOf, hostActOf)`: a candidate unit is a question when its speech act (edits applied) is question; a host unit when its host act is question. `hostAsks` is removed.

### Reply links (`src/lib/server/reply-links.ts`)
- `linkModel()` = `LINK_MODEL` (models group, default `anthropic/claude-haiku-5.5`), `linkConcurrency()` = `LINK_CONCURRENCY` (pipeline group, default 4, 1–12). `canLink()` = not mock and an OpenRouter key.
- `linkTranscript(units, { sections, hostActOf, nameOf })`: the measured text. Trimmed units are left out; a turn is consecutive units of one speaker; a `## 段落：<申論或結論|媒體提問|交叉詰問>` line before the first turn of each new section kind (unclassified = statement); an empty line before every turn; one line per unit `id|name<tag>|text`, where host units get （提問）, （背景） or （程序） from their act (no act → （程序）).
- `buildLinkMessages(transcript, turn, name)`: `[system: LINK_SYSTEM, user: [ { type:'text', text:'整場辯論的逐字稿：\n\n' + transcript, cache_control: { type: 'ephemeral' } }, { type:'text', text: '請標註這一輪：<name>的發言，單位 s1、s2。' } ]]`. Only the transcript part has `cache_control`. `LINK_SYSTEM` is the measured system prompt verbatim.
- `validateLinks(raw, turn, ctx)` returns `{ units, errors }` with the measured checks and messages. Invalid parents are dropped and listed; a unit missing from the answer is listed.
- `linkTurn(turn, transcript, ctx, { chatFn, signal, model })`: up to two requests; the second carries the assistant answer and the reasons; after the second failure it keeps the valid parts (missing units get no parent). Returns the first parent of each unit (ritual or no parent → null), the errors left, the cost and the request count. A `SpeakerError` (network, key, cancel) is thrown: the job fails with its message and continue redoes the turns without links. This is different from the unit split, which falls back: a fallback for links would silently give no chains.
- A candidate turn = consecutive units of one candidate (with trimmed units left out). The job sends the first turn that needs links alone (it writes the cache), then the others with `mapPool(linkConcurrency())`. After each turn it saves the file (through the run's write queue). Continue skips a turn when every unit of it has an entry in `replies`.
- When one turn fails, the job aborts the other requests (its own `AbortController`, linked to the job's signal), waits for the pool, saves the turns that came back (they were paid for), and then fails with the message. The pool has ended before the step is marked failed, so nothing is written after that.
- The request body for links: `max_tokens: 8000`, `usage: { include: true }` and no `temperature` (as measured). `chatFull` gets `temperature: null` (left out) and `extra` fields for this; other callers keep `temperature: 0`.

### `chat` with parts and usage
`ChatMessage` keeps `content: string` (its callers and tests read it as text). A new `ChatInput` has `content: string | ContentPart[]`; `chatFull(messages: ChatInput[], opts)` returns `{ content, usage }` (`usage.cost` from OpenRouter, 0 when missing). `chat()` calls it and returns the text, so the other callers do not change. The link module's `deps.chatFn` has the `chatFull` shape.

### Fake links (mock mode or no OpenRouter key)
`mockLinks(view, labelOf)` in `mock.ts`, structural and deterministic, from the same rounds as the kind rules: an answerer's unit in a cross-examination round → the first question in the asker's turns of the round before it (none → no parent); a unit in the asker's third turn → the first unit of the answerer's reply turn just before it; a candidate unit in a media round → the question that opened the round; everything else → null. Every result passes `validateLinks`. This replaces the bigram fake, which chained 193 units.

*Deviation from the brief:* one more rule — a unit outside the rounds (a statement) whose mock category is defense → the last earlier attack on that candidate by another candidate. Reason: the built-in sample has only statements, so without this rule mock mode shows no chains and no attack replies at all, and the e2e tests of the chain lines, the line card and the attack lines have nothing to show. The depth stays at most 2 (checked in `test/analysis-exchanges.test.ts`).

### Link kinds by rules (`src/lib/shared/exchanges.ts`)
`debateRounds(units, sections, isQ)` gives the turns (trimmed units left out) with their section kind, round, position and whether it is an asking turn, as in the measured `kindRules`:
- In a cross section, candidate turns only: a new round at the first candidate turn of the section, when the same candidate speaks twice in a row, or after 4 turns; positions 0 and 2 are the asker's turns. Host turns inside the section do not count.
- In a question section: a new round when the section starts and at each host turn that has a question unit; every turn of the section gets the current round.
- Statement sections have no rounds.
- *Small difference from the measured script:* a question section also starts a new round when the section starts. In the script, a candidate turn at the start of a question section, before any host question, could share the round number of the last cross-examination round. On the measured debate the kinds are the same for all 29,904 candidate-unit pairs (checked with a copy of the old `kindRules`).

The openers are the question units of the asker's turns and the host question units. `linkKind(child, parent)`:
- same round, the parent is from the asker (asking turn, or a host question), the child is not in an asking turn, and the parent is a question or an attack (effective category) → `answer`;
- same round, the child is in an asking turn, and the parent is in the reply window (`replyWindows` from the openers, without linked units, as measured) of a question by the child's speaker → `follow_up`;
- else `rebut`.

`exchangeView(units, sections, { isQ, isAttack, parentOf })` returns `{ rounds, openers, kindOf(child), followUpOf(child) }`. The page computes it from `app.sentences`, `app.sections`, the effective speech acts and categories, `app.hostActs` and `app.parentOf`, so a parent correction changes the kind at once. The server job uses the same function.

*Alternative:* store the kinds in `analysis.json`. Rejected: a parent correction would need a new analysis.

### Stages 4 and 5
`questionsToJudge` = the openers, plus question units in statement sections (or unclassified) that a unit of another speaker has as its effective parent. Rhetorical questions inside answers in question or cross sections are not judged any more. *Assumption:* "questions in statement sections that someone links to as an answer" means any link, because the rules give no answer kind in a statement section. `followUpTargets` = units whose link kind is `follow_up`; the question is the asker's opener whose window holds the parent. The reply text of the follow-up item stays the window of that question for the parent's speaker.

### Replies of an attack (`src/lib/shared/attacks.ts`)
`attacksOf({ sentences, labels, eff, attacker, target })` for the counts; `attackPairs({ …, parentOf })` adds `replies`: units by the target whose effective parent is the attack, any category, in time order. A target that is not a candidate has no replies. `AttackDetails` and `AttackMode` show the category (and the defense method for a defense) next to each reply. `AttackMatrix` uses `attacksOf` and needs no parents.

### Explore line card
`edgeDetail` loses `defends` and gets `kind` from `kindOf`. The chip shows 回答 / 追問 / 反駁. 

### Export, publish, public site
Export: `responds_to` is removed; `reply_kind` (answer / follow_up / rebut, empty without a parent) is added after `replies_to`. The bundle loses `links` and keeps version 2 (no reader needs to tell the two shapes apart: the public adapter ignores `links` in old files and derives the replies from `repliesTo`). The public adapter gives `parentOf` to `Stats`.

### Estimate
`linkEstimate(chars, turns, model)` in `estimates.ts`: transcript tokens T = chars × 1.3 + 1000 (system prompt), requests = turns × 1.25 (retries), one cache write of T, cache reads of T for the other requests, 300 fresh tokens and 1,350 output tokens per request; Haiku 5.5 prices (cache write ×1.25, cache read ×0.1 of the input price). For the measured debate (28,975 characters, 42 candidate turns) it gives about US$0.06. The analysis card shows it after the Jev estimate as 「找回應連結粗估約 …」 when `/api/config` says a link model is used.

### Tests
- `ANALYSIS_BATCH_DELAY_MS` (test only) now also delays the batches of the host, answer and follow-up passes, so that a test can cancel in those passes (the mock passes finish in a few milliseconds).
- The e2e app runs with `MOCK=1`, so no link request reaches the fake OpenRouter. The fake still answers link requests with valid JSON (every unit without a parent), so a test without `MOCK` can use it.

## Risks / Trade-offs

- [OpenRouter fails in the middle] → The job fails with the message; the links of finished turns are saved; continue does only the rest.
- [Prompt caching is not used by the provider] → The cost is about 5× higher (still under US$0.30 a debate). The saved `linkCost` shows it.
- [Kinds depend on the user's sections] → Wrong sections give wrong kinds. The sections are already checked by the user in the speaker step.
- [Old runs] → They have no host acts, so their host units are not questions and their stage 4 results are not re-made. The owner makes a new analysis (AGENT.md principle).
