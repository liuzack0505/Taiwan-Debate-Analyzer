# Tasks

## 1. Settings and types

- [x] 1.1 Add `RECHECK_MODEL` (group models, default `DEFAULT_TEXT_MODEL`, label 「複查低信心」) to `src/lib/server/settings.ts`; update the `LOW_CONFIDENCE` description.
- [x] 1.2 Add `lowConfidence` and `recheckModel` to `AnalysisSettings`; read both when an analysis starts (`recheckModel` is null in mock mode or without a key).
- [x] 1.3 Add the optional `recheck` fields to `Label`, `Judgment` and `FollowUp` (`src/lib/shared/types.ts`, `analysis.ts`) and save and load them in `analysis.json`.

## 2. The recheck module

- [x] 2.1 Create `src/lib/server/recheck.ts`: build the prompt from the Jev question builders, the transcript part with the cache mark, the batch part, and the JSON answer shape.
- [x] 2.2 Check the answer (each item once, each asked field present, each value a choice), ask once more with the errors, keep Jev's value for a field that still fails; a `SpeakerError` stops the analysis.
- [x] 2.3 Pick the items: low fields of a label, a judgment below the threshold (answered, or the type of non-reply when not replied to; save the confidence of the type), a follow-up below the threshold; skip items that already have a `recheck` key.
- [x] 2.4 Send the first batch alone, the rest at the link concurrency, save after each batch, and add the cost to `meta.linkCost`.

## 3. The analysis passes

- [x] 3.1 In `runJob`, run the label recheck after the host acts and before the reply links; run the judgment recheck after the judgments and the follow-up recheck after the follow-ups.
- [x] 3.2 Make continue ask only the items that are low and not yet asked; make the reply-passes mode keep rechecked labels and redo the recheck of the judgments and follow-ups.
- [x] 3.3 Add the phases `recheck-labels`, `recheck-answers`, `recheck-followups` to the progress text in `src/lib/client/app.svelte.ts` (no estimate before the run: the number of unsure answers is not known; the real cost goes in the saved link cost).
- [x] 3.4 Skip all three passes in mock mode and write no `recheck` keys.

## 4. Showing the result

- [x] 4.1 `SentenceList.svelte`: mark rechecked fields and show 「Jev：… %」 for a changed category.
- [x] 4.2 `unitCard` in `src/lib/shared/explore.ts` and the card in `ExplorePage.svelte`: the line 「Haiku 重選，Jev：…」; the public adapter builds no such line.
- [x] 4.3 `ChainMode.svelte`: remove the verdict chips from the tree rows.
- [x] 4.4 `ChainMode.svelte`: also remove the verdict summary (point card and point list rows) and the legend; update the tests that expected them.

## 5. Tests

- [x] 5.1 New `test/recheck.test.ts` with a fake `chatFn`: only low fields asked, value outside the choices keeps Jev's value, one retry, `recheck` keys written, mock mode sends nothing.
- [x] 5.2 Extend the analysis tests: pass order, continue after a cancel, reply-passes mode keeps rechecked labels, cost includes the recheck.
- [x] 5.3 Extend `unitCard` and the explore component tests: no chip in `#chain-tree`, summary and legend stay; the rechecked line on the card; public card has none.
- [x] 5.4 Update the e2e tests that look for a verdict chip in the explore panel tree.

## 6. Documents and real check

- [x] 6.1 Update AGENT.md (pass list, `analysis.json` shape, file map) and README (the recheck and the setting).
- [x] 6.2 Run `npm run check`, `npm test`, `npm run test:e2e`, and the mock run from AGENT.md.
- [x] 6.3 Run the TVBS analysis with the key; write the number of changed fields and the added cost in `experiment.md`.
