# Tasks

## 1. Server: no judgment and no reaction

- [x] 1.1 Remove the steps `answer`, `recheck-answers`, `reaction` and `recheck-reactions`, the types `Judgment` and `Reaction`, and the saved fields `judgments` and `reactions` from `src/lib/server/analysis.ts` (also the `done` input and the `exchanges` mode reset); the analysis is complete after the points. Verify: `test/analysis*.test.ts` pass after their update, and a mock analysis saves no `judgments`.
- [x] 1.2 Remove `judgeAnswers`, `judgeReactions` (`jev.ts`), `buildAnswerQuestions`, `buildReactionQuestion` (`questions.ts`), `judgmentQuestions`, `applyJudgmentRecheck`, `applyReactionRecheck` (`recheck.ts`) and the mock answers (`mock.ts`). Delete `test/jev-replies.test.ts`; update `test/questions.test.ts`, `test/recheck.test.ts`, `test/analysis-recheck.test.ts`, `test/analysis-replies.test.ts`, `test/analysis-exchanges.test.ts`. Verify: these tests pass.
- [x] 1.3 Remove `replyKind`, `questionFor`, `evidence()`, `reactions()` and `judgmentKey` from `src/lib/shared/exchanges.ts`; update `test/exchanges.test.ts`. Verify: the track tests pass without a change of their expected tracks.
- [x] 1.4 Remove the progress text of the four phases and `replyJevEstimate` (`estimates.ts`, the analysis card); update `test/estimates.test.ts` and the card tests. Verify: the tests pass.

## 2. Corrections, labels and downloads

- [x] 2.1 `src/lib/shared/label-edits.ts`: remove `answered`, `nonReply`, `ANSWERED_OPTIONS`, `NON_REPLY_OPTIONS`, `REACTION_OPTIONS`, `trimJudgment`, `effJudgment`; `parseEdits` refuses a key with `:`. Remove the judgment branch of the server route that saves corrections. Update `test/label-edits.test.ts` and `test/runs-write.test.ts`. Verify: a request with `s12:c1` gets an error in the test.
- [x] 2.2 `src/lib/shared/labels.ts`: remove `ANSWERED_LABELS`, `NON_REPLY_LABELS`, `REACTION_LABELS`, `VERDICT_ICONS`, `IMPLICIT_NOTE`; remove them from `/api/config`, `questions.ts` and `src/public/lib/adapt.ts`. Verify: `npm run check` has no error.
- [x] 2.3 `src/lib/client/export.ts`: remove the `reaction` and `judgments` columns of the CSV and the `judgments` part of the JSON; update `test/components/export.test.ts`. Verify: the test checks that the CSV has `asks` and `points_at` and no `reaction`.

## 3. Publishing and the public site

- [x] 3.1 `src/lib/shared/publish.ts` and `src/lib/server/publish.ts`: `BUNDLE_VERSION` 5, no `judgments`, no `reactions`; update `test/publish.test.ts`, `test/publish-server.test.ts`. Verify: the tests check version 5 and the absence of the two fields.
- [x] 3.2 `src/public/lib/adapt.ts` and `PublicAnalysis.svelte`: no judgments, no reactions, no exchanges panel; update `test/public-adapt.test.ts`, `test/components/public-analysis.test.ts`, `test/components/public-explore.test.ts`, `test/public-build.test.ts`. Verify: the tests pass.

## 4. Pages of the app

- [x] 4.1 `src/lib/client/app.svelte.ts` and `explore-source.ts`: remove `judgments`, `judgmentKeys`, `judgmentOf`, `setJudgment`, `reactions`, `reactionOf`. Verify: `npm run check` has no error.
- [x] 4.2 Delete `Exchanges.svelte`, `VerdictChip.svelte`, `VerdictLegend.svelte` and `test/components/exchanges.test.ts`; remove the 交鋒 section from the 統計 tab. Update `test/components/results-tabs.test.ts`. Verify: the test checks that the 統計 tab has no `#exchange-counts`.
- [x] 4.3 `src/lib/shared/explore.ts`: remove `ChainVerdict`, `verdicts`, `reaction`, `edgeDetail` judgment fields from `chainRows`, `chainTree` and `edgeDetail`; update `test/explore.test.ts`. Verify: the tree tests pass with the same order of rows.
- [x] 4.4 `PointsTab.svelte` and `TrackGraph.svelte`: no verdict summary on a row, no verdict menu and no reaction kind on a box, no tag on a line, no legend. Update `test/components/points-tab.test.ts`. Verify: the test checks that the graph has no `[data-edge-tag]` and no `[data-verdict]`.
- [x] 4.5 Explore page (`ExplorePage.svelte`, `ChainMode.svelte`, `ExplorePanel.svelte`): the line card shows the two units only; no exchange table in the panel. Update `test/components/explore*.test.ts`. Verify: the tests pass.
- [x] 4.6 `src/lib/styles/app.css`: remove the verdict tokens and the classes `.vd-*` and `.ex-*` that no page uses; update `test/style-contrast.test.ts`. Verify: `grep -rn "vd-\|verdict" src` gives no result.

## 5. Documents

- [x] 5.1 `README.md` and `README.en.md`: remove the text about the answer judgments, the non-reply kinds, the reactions, the exchanges table and the correction of verdicts; correct the cost and the recheck paragraph. Verify: `grep -n "隱含回答\|沒有回答\|質疑回答\|Bull" README.md README.en.md` gives no result.
- [x] 5.2 `AGENT.md`: update the file table and the notes for each changed file. Verify: `grep -n "judgment\|reaction\|verdict" AGENT.md` gives only lines that are still true.

## 6. Integration

- [x] 6.1 Run `npm run check` and `npm test`. Verify: no error and no failed test.
- [x] 6.2 Update the e2e specs that name a verdict (`e2e/public.spec.ts`, `e2e/explore.spec.ts`, `e2e/analysis.spec.ts`) and run `npm run test:e2e`. Verify: no failed test.
- [x] 6.3 Run a mock analysis in the app and look at the 統計 tab, the 討論點 tab and the explore page. Verify: no verdict, no reaction kind, no exchanges table, and the graph draws.

## Workflow follow-up

- Publish each public debate again (bundle version 5).
- Archive the change; if the archive refuses the empty `reply-classification` spec, delete `openspec/specs/reply-classification/`.
