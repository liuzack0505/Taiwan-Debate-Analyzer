# Tasks

## 1. Find what new runs use

- [x] 1.1 Trace every call of `buildSentences`, `marksFromSpeakers`, `LEGACY_KEYS`, the unit version fields (`units`, `ends`, `marks`, `display`) and the bundle version, and record which ones new runs, mock mode, the sample, `npm run sample`, the public site and the scripts use. Verify: design.md Decisions 1 to 7 list each caller and the reason to keep or remove it.
- [x] 1.2 Check the review's list against the code. Verify: design.md says that `runs.ts` has no handling of runs saved with three or four steps.

## 2. Units and the analysis

- [x] 2.1 In `src/lib/shared/segment.ts`, remove the builders of versions 1 and 2, `END_P`, `UNIT_MIN`, `UNIT_CAP`, `TERMINAL` and the options `gap`, `soft`, `hard`, `ends`, `marks`; `version` takes 3 or 4 and defaults to `CURRENT_UNITS` (4). Remove `display` from `Sentence` in `types.ts`. Verify: `npm run check` has 0 errors and `test/units-v4.test.ts` passes (version 3 sentences, version 4 groups, the same units in two builds).
- [x] 2.2 In `src/lib/server/analysis.ts`, `buildItems` takes only the grouping; the job always runs the reply passes and saves `units: 4`, `groups`, `sections` and the reply data; `startAnalysis` takes the grouping from the unit step on restart and from the analysis on continue and `replies` (409 without one), with no version checks. Update the callers in `publish.ts`, `summary-job.ts`, `units.ts` and the corrections route. Verify: `test/analysis-versions.test.ts`, `test/analysis.test.ts`, `test/analysis-replies.test.ts`, `test/analysis-exchanges.test.ts`, `test/summary-job.test.ts` and `test/publish-server.test.ts` pass.

## 3. Page, corrections and public site

- [x] 3.1 In `src/lib/client/app.svelte.ts`, remove `units`, `ends`, `marks`, the punctuation cache and the `marksFromSpeakers` conversion; `unitOpts` gives version 4 with the analysis grouping, else version 3; `canRedoReplies` and `repliesStale` check that the analysis has units. Remove `punct` from `Transcript` and `SpeakersStep`. Verify: `test/components/step-heads.test.ts` passes (the 「只重做回應分析」 button shows only with loaded units and every label), and the e2e tests of the speaker step and the analysis pass.
- [x] 3.2 Replace `s.display ?? s.text` with `s.text` in `SentenceList`, `AttackDetails`, the explore page, its modes and its article, and the public stage. Verify: `grep -rn "display ??" src` finds nothing and the explore and public component tests pass.
- [x] 3.3 In `src/lib/shared/label-edits.ts`, remove `LEGACY_KEYS`. Verify: `test/label-edits.test.ts` expects `null` for an edit with `hasEvidence`, and `test/runs-server.test.ts` expects 400 for it from `PUT /api/runs/:id/overrides`.
- [x] 3.4 In `src/lib/shared/publish.ts` and `src/public/lib/adapt.ts`, remove `display` and the version checks. Verify: `test/publish.test.ts`, `test/components/public-chain.test.ts` (a bundle without exchanges shows no panel) and `e2e/public.spec.ts` pass.
- [x] 3.5 Remove `VIA_LABEL.whisper` from `src/lib/client/util.ts` and rewrite the comments that describe old versions. Verify: `grep -rn "第 [12] 版\|舊的分析\|舊紀錄" src` finds only the bundle version comments.

## 4. Tests

- [x] 4.1 Delete `e2e/old-runs.spec.ts` and `e2e/old-runs-fixtures.ts`; move the sample-run test to `e2e/analysis.spec.ts`. Verify: `npm run test:e2e` runs the moved test and it passes.
- [x] 4.2 Delete the unit tests of old formats (`test/segment.test.ts` versions 1 and 2, `test/analysis-versions.test.ts` versions 1 and 2 and the old evidence fields, the display test in `test/publish.test.ts`, the version 1 bundle test and fixture) and change the tests that used an old format as a shortcut. Verify: `npm test` passes; the change in the count is recorded in 6.1.

## 5. Specs and docs

- [x] 5.1 Write the spec deltas (design Decision 9): REMOVED for `reply-chains` "Older analyses show the chains as not analyzed" and `transcript-source` "Runs saved before this source form still open"; MODIFIED with new scenario text in `app-shell` and `reply-classification`; REMOVED and ADDED under a new name, without the old-run scenario, in `analysis-runs`, `analysis-publishing`, `policy-summary`, `public-site` and `speaker-identification`; MODIFIED in place for the two other `public-site` requirements. Verify: `openspec validate remove-old-run-code --strict` passes.
- [x] 5.2 Update AGENT.md: the `segment.ts` row (versions 3 and 4, `CURRENT_UNITS = 4`), the `runs.ts` row (no step handling of old runs), the `analysis.ts` row, the data flow (the unit step makes the units, the analysis reads them), the data shapes, the e2e row, the publishing notes, the speakers section and the front-end conventions. Verify: `grep -n "CURRENT_UNITS = 3\|runs saved with three\|old-runs\|version 1 = " AGENT.md` finds nothing.

## 6. Checks

- [x] 6.1 `npm run check`, `npm test` and `npm run test:e2e` pass. Verify: 0 errors, all unit and e2e tests green; numbers recorded here. Result: check 0 errors (before 0); unit tests 506 in 78 files (before 519: 13 removed, 7 version 1 and 2 builder tests in `test/segment.test.ts`, 4 old-format tests in `test/analysis-versions.test.ts`, 1 display test in `test/publish.test.ts`, 1 version 1 bundle test in `test/components/public-chain.test.ts`); e2e 60 (before 64: the 5 tests of `e2e/old-runs.spec.ts` removed, the sample-run test added to `e2e/analysis.spec.ts`). The e2e app runs the built server in mock mode, which covers the smoke check of AGENT.md (sample, units, analysis, results) without console errors.
- [x] 6.2 `openspec validate remove-old-run-code --strict` passes. Verify: the command says the change is valid.
