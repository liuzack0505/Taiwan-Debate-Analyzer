# Proposal

## Why

The reply links are the base of the chains, the answer judgments and the follow-ups, and they are not good enough. Stage 3 asks Jev to pick a parent from the recent units of other speakers. On the TVBS / 三立 debate (experiment.md section 8) it finds a correct parent for only 59% of the units that have one (precision 0.81), it misses most later parts of an answer, and it links the greetings of the candidates to the greetings of the host. A second Jev stage links each defense to an attack, but it only looks at units labelled defense, so most replies to an attack are not found. The host units have no classification, and the question-mark rule (`？` or 請問) misses two of the seven media questions.

The measurement found a better flow: Jev labels each host unit (question, procedural, context; 98.9% right, all 7 media questions found), Claude Haiku 5.5 reads the whole transcript once per candidate turn and lists the parents (precision 0.95, recall 1.00, first parent only 0.93 / 0.98), and simple rules give the kind of each link (answer, follow-up, rebut; 0.96). The whole debate costs about US$0.06 with prompt caching.

## What Changes

- New pass after the classification: Jev labels each moderator and media unit as question, procedural or context. The analysis saves it as `hostActs`. A host unit is a question only when its act is question; the question-mark rule is removed from the real path.
- Stage 3 is replaced: one OpenRouter request per candidate turn (`LINK_MODEL`, default `anthropic/claude-haiku-5.5`) with the whole transcript in a cached prefix. The answer is checked (each unit once; a parent is earlier, by another speaker, and a host parent only when it is a question; a ritual unit has no parent) and asked again once with the reasons; after a second failure the valid parts are kept. The unit keeps only its first parent. The links are saved after each turn and a continued analysis skips the turns that are done. The cost from OpenRouter is saved in the analysis meta.
- The kind of each link (回答 answer, 追問 follow-up, 反駁 rebut) comes from rules on the turn order, computed when the page reads the run, so the user's parent corrections change it at once.
- The answer judgments start only from the questions in the asker's turns of a cross-examination round, the host and media questions, and questions in statements that someone replies to. The follow-up targets are the links of kind follow-up. The Jev questions of these stages do not change.
- **BREAKING** Stage 2 (defense → attack links by Jev) is removed: no `links` in `analysis.json`, the published bundle and the export (`responds_to`). The replies of an attack are now the units of the attacked candidate whose parent is that attack, of any category; the attack panels show the category of each reply.
- Mock mode and runs without an OpenRouter key: a keyword fake for host acts and a structural fake for the links, which replaces the old fake that made one long chain.
- UI: progress names for the new passes, the kind on the explore line card, the link model and its concurrency on the settings page, the links named in the note about OpenRouter, and a link estimate on the analysis card.
- `scripts/measure-links.ts` measures the app's own code.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `reply-chains`: how a parent is found (Haiku per turn, checked, first parent kept, saved per turn), the link kinds by rules, the disclosure and estimate of the link step; the defense links are removed.
- `reply-classification`: host units get an act from Jev; the questions to judge and the follow-up targets come from the link kinds.
- `attack-details`: the replies of an attack come from the reply links, of any category, with the category shown.
- `debate-explorer`: the line card shows the kind of the link; the attack mode shows the derived replies.
- `analysis-publishing`: the bundle has no defense links; the public attack panel (shared with `attack-details`) uses the parents in the bundle.
- `app-settings`: the link model and the link concurrency; the OpenRouter card names the links.
- `analysis-runs`: the analysis saves the host acts, the links per turn and the link cost.

## Impact

- Code: new `src/lib/server/reply-links.ts`; `speakers.ts` (`chat` accepts content parts and returns usage through `chatFull`), `questions.ts`, `jev.ts`, `mock.ts`, `analysis.ts`, `settings.ts`, `shared/exchanges.ts`, `shared/attacks.ts`, `shared/explore.ts`, `shared/estimates.ts`, `shared/publish.ts`, `server/publish.ts`, `public/lib/adapt.ts`, `client/app.svelte.ts`, `client/export.ts`, `Stats`, `AttackMatrix`, `AttackDetails`, `AttackMode`, `ExplorePage`, `Results`, `AnalysisPanel`, `PublicAnalysis`, the home note, `/api/config`.
- Data: `analysis.json` gains `hostActs` and `meta.linkCost` / `meta.linkModel`, and loses `links`. Old runs are not converted (AGENT.md principle).
- External: one OpenRouter request per candidate turn (about US$0.06 for a 96-minute debate) and one Jev request per host unit (under US$0.005).
- Tests: unit tests for the new module and rules, updated analysis, publish, attack and explore tests, the e2e fake OpenRouter.
- Docs: AGENT.md, README.md, experiment.md section 8.
