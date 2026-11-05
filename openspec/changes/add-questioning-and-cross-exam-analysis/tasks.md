# Tasks

## 1. Remove the evidence and promise fields

- [x] 1.1 In `questions.ts`, `types.ts`, `jev.ts` and `mock.ts`, remove `has_evidence`, `is_promise`, `hasEvidence` and `isPromise`; verify `npm run check` lists no use left in these files and a classify test shows no old key in the question set.
- [x] 1.2 In `label-edits.ts`, remove `hasEvidence` and make `parseEdits` accept and drop a legacy `hasEvidence` key; verify `label-edits.test.ts` covers an old edit that is ignored and not rejected.
- [x] 1.3 In `Stats.svelte`, `export.ts`, `policy.ts` and `policy-summary.ts`, remove the evidence and promise counts, columns and the two prompt marks; verify the component, export and summary tests pass.
- [x] 1.4 Verify an old saved run (labels with the two old numbers, edits with `hasEvidence`) opens and saves through the API; add the case to `old-runs-fixtures.ts` and `analysis-versions.test.ts`.

## 2. Test data and Bull's list

- [x] 2.1 Add a test fixture from the ETtoday transcript of the 2026 Taipei debate (`test/fixtures/`), with a hand split into units for five turns (the first 蔣萬安提問, the first 蔣萬安追問, the TVBS question, the SET question, one long answer) and the role labels kept only as expected turn links; verify the fixture loads in a test and its hand split covers each turn once.
- [x] 2.2 Read Bull and Mayer (1993, Political Psychology 14(4)) and check the twelve non-reply types and their names; record any change in `design.md` Decision 4. Verify by listing the paper's categories next to the ones in the code.

## 3. Units (version 4)

- [x] 3.1 In `segment.ts`, add version 4 to `buildSentences` (units from the starting sentences and saved `groups`, short-unit merge, stable ids) and set `CURRENT_UNITS = 4`; verify unit tests for merge, split at a cue, coverage, the same units in a browser-style and a server-style build, and versions 1 to 3 unchanged.
- [x] 3.2 Add the server unit splitter (OpenRouter, prompt with the rules for one move and question facets, coverage check, one retry with the reason, fallback to sentences, concurrency) and add it to the disclosure texts; verify unit tests with a fake chat model for a valid split, an invalid split that retries, a failure that falls back, and the facet rule on the TVBS and SET questions of the fixture.
- [x] 3.3 In `analysis.ts`, run the splitter before classification, save `groups` and the fallback count first, and reuse them on continue; verify an API test that a continued analysis does not split again and that a run without a key uses the fallback.
- [x] 3.4 Measure the splitter on the fixture (boundary F1 against the hand split, compared with one unit per sentence) and record the numbers in `design.md`; verify the split beats the sentence baseline before the default model is fixed.

## 4. Questions and the analysis passes

- [x] 4.1 In `questions.ts`, add `speech_act`, the `replies_to` options, `answered`, `non_reply_type` and `follow_up` with their criteria and the cut lengths; add the label names to `labels.ts` and settle the Chinese words; verify tests for the option keys and that every value has a label.
- [x] 4.2 Add the shared module for sections (per-turn kinds chosen by the user, gaps allowed; no guess), reply windows and chains (trees, branching, crossing sections, "the chain of unit X"); verify unit tests for question-answer-follow-up, one question with two answers, two questions in one turn each with its own chain, a complete dodge, a chain across sections, a lone question, and saving per-turn kinds as sections.
- [x] 4.3 In `jev.ts` and `mock.ts`, add the parent, judgment and follow-up calls and their mocks; verify unit tests with a fake Jev for the options sent, which units are asked, the cut, and a low-confidence parent counting as none.
- [x] 4.4 In `analysis.ts`, add passes 3 to 5 after the defense links, save after each batch, and support cancel, failure and continue; verify `analysis-versions.test.ts` and an API test for a run with a media question to two candidates and a cross-examination round, including a resumed job, and score the parents against the fixture's turn links.
- [x] 4.5 Add `speechAct`, `repliesTo`, `followUp` and the judgment edits to `label-edits.ts` (apply, trim, parse, with the earlier-unit-by-another-speaker rule); verify `label-edits.test.ts` for a change, an unchanged value, an unknown value, an invalid parent, and a value for an old analysis.

## 5. The local pages

- [x] 5.1 In `SpeakersStep.svelte` and `app.svelte.ts`, list every turn with a kind select that starts unclassified and a split at one of its sentences, and save the kinds and the split points with the speakers; verify a component test and an e2e test that a chosen kind is used by the next analysis.
- [x] 5.2 In `SentenceList.svelte`, show units with the speech-act column in place of evidence; verify `sentence-details.test.ts` for the values, the not-analyzed state, an edit saved apart, and an old version 3 analysis.
- [x] 5.3 Add the `Exchanges` component (counts per candidate and section, "not analyzed"; the chains, the judgment, follow-up and parent selects were built and then taken out on 2026-11-06 until the chain display is designed) and add it to `Results.svelte`; verify component tests for the counts, no chains, and the empty state.
- [x] 5.4 Add the section filter to `Stats.svelte`; verify a component test that the unit counts follow the chosen section.
- [x] 5.5 In `export.ts`, add the speech act, the parent, the follow-up kind and the judgments to the CSV/JSON (edits applied); verify `export.test.ts`.

## 6. Publishing and the public site

- [x] 6.1 In `publish.ts`, make bundle version 2 (units, speech act, parent, follow-up, sections, judgments; no evidence or promise; corrections applied); verify `publish.test.ts` and update `test/helpers/examples.ts` with a version 1 and a version 2 fixture that has a branching chain across sections.
- [x] 6.2 In `adapt.ts` and the public stage, read versions 1 and 2, scroll units, and add the question and judgment lines to the card; verify `public-stage.test.ts` and `read-only.test.ts` for both versions and a long unit that stays current for its whole range.
- [x] 6.3 Add the `ChainCard` and the read-only exchanges to the public page: hover, keyboard focus or tap on any unit of a chain shows the whole chain with a play button on each step, a tap outside closes it, and nothing is shown for a question with no replies or an old bundle; verify a component test for a question, a middle answer, a chain across sections, tap and keyboard, and an e2e check at phone width.
- [x] 6.4 Run `npm run build:public` with both fixtures and open the result with `npm run preview:public`; verify both pages load and hovering the demo question shows its whole chain.

## 7. Documents and final checks

- [x] 7.1 Update `AGENT.md` (units version 4, the splitter, sections, the question list, label and edit shapes, the file map), `README.md`, `README.en.md`, and the e2e specs (`analysis.spec.ts`, `publish.spec.ts`); verify no file under `src`, `test`, `e2e` or the docs still names `hasEvidence`, `isPromise`, `has_evidence` or `is_promise` except the legacy-input handling and its tests.
- [x] 7.2 Run `npm run check`, `npm test` and `npm run test:e2e`; verify all pass.
- [x] 7.3 Run `openspec validate add-questioning-and-cross-exam-analysis --strict`; verify it passes.

## Workflow follow-up

- Archive the change after review.
