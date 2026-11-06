# Proposal

## Why

A debate has three kinds of section: statements, media or citizen questions, and cross-examination. The app handles only statements well. It cuts the transcript into sentences and judges each one alone, but a turn in a cross-examination can comment on the last answer and then ask two new questions, a media question can have several facets, and one answer can take five sentences. A sentence and a turn are both the wrong size for linking questions to answers. We need a unit that holds one move: one question, one claim or one answer. Two of the current Jev questions, `has_evidence` and `is_promise`, are also weak and are not needed.

## What Changes

- Add **units** (version 4 of the analysis units): a unit is a run of whole cues that does one thing: asks one question (with its facets), makes one claim or gives one answer. It may span several sentences or be part of one. One LLM pass per turn groups the sentences into units, merging and splitting with a reason; the result is saved so that the page and the server rebuild the same units.
- Every Jev question is asked per unit: `function`, `topic`, `target`, `defense_type`, the new `speech_act` (question, assertion, other) and the new `replies_to` (the earlier unit it answers, or none).
- Judge each question unit against the reply of each candidate who answers it: `answered` (reply, reply by implication, no reply — Bull and Mayer's three codes) and, if not fully, `non_reply_type` from Bull and Mayer's typology (12 types). Judge each unit that reacts to an answer to the speaker's own question: `follow_up` (accepts, challenges, re-asks, moves on).
- Build **chains** from `replies_to`: a chain is a tree of units, can branch and can cross sections.
- Add **sections** (statement, question round, cross-examination), chosen by the user for each turn in the speaker step (no automatic guess).
- Show units everywhere: the list, the statistics (split by section), the exchanges panel, the exports, the published bundle and the public teleprompter. On the public site, hovering or tapping a unit of a chain shows the whole chain.
- Keep the existing link from a defense unit to the attack unit it answers.
- Remove `has_evidence`, `is_promise`, `hasEvidence` and `isPromise` everywhere; the evidence column becomes a speech-act column.
- Old analyses (versions 1 to 3) open as before, with the new parts shown as not analyzed. Old corrections of evidence are ignored.
- **BREAKING**: the published bundle format changes (version 2).

## Capabilities

### New Capabilities
- `discourse-units`: what a unit is, how a turn is split into units, how the split is checked, saved and rebuilt, and the fallback when it cannot be made.
- `debate-sections`: the three kinds of section, how the user classifies each turn, and the statistics split by section.
- `reply-chains`: the `replies_to` link between units, chains of units, reading the whole chain from any unit, and editing links.
- `reply-classification`: the speech act of a unit, the judgment of each question against each reply (answered, Bull's non-reply types), the follow-up kind, and the counts.

### Modified Capabilities
- `sentence-units`: the strong-punctuation rule now makes the starting sentences of version 4, not the final units.
- `analysis-runs`: a saved analysis keeps the version 4 grouping; corrections cover the speech act, the parent and the reply judgments, and drop evidence.
- `app-shell`: the list shows units with a speech-act column; the results gain the section filter and the exchanges panel.
- `analysis-publishing`: the bundle holds units, speech acts, parents, sections and reply judgments, and no evidence or promise.
- `public-site`: the teleprompter scrolls units; the card shows the speech act and the reply judgment; hovering a unit of a chain shows the whole chain; the exchanges are shown read-only.

## Impact

- Code: `segment.ts` (version 4 builder), a new unit-splitting module on the server (OpenRouter, like the policy summary), a new shared module for chains and reply windows, `questions.ts`, `jev.ts`, `mock.ts`, `analysis.ts` (new passes), `types.ts`, `label-edits.ts`, `publish.ts`, `policy.ts`, `policy-summary.ts`, `labels.ts`; `Stats.svelte`, `SentenceList.svelte`, `SpeakersStep.svelte`, `Results.svelte`, new `Exchanges` and `ChainCard` components, `app.svelte.ts`, `export.ts`; the public adapter and stage.
- Data: `speakers.json` gains sections; `analysis.json` gains `units: 4`, the grouping, parents, reply judgments and corrections. No migration of old files.
- External: one OpenRouter request per turn to split units; the disclosure of what is sent to OpenRouter must name it.
- Tests: fixtures and tests that use the removed fields; new tests, including a test set from the ETtoday transcript of the 2026 Taipei debate (used as test data only, never as app input).
- Docs: `AGENT.md`, `README.md`, `README.en.md`.
- Out of scope: any news search, rewriting units as self-contained propositions, editing unit boundaries by hand, reading turn roles from a reference transcript.
