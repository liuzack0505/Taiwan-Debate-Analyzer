# Tasks

Sections 1 to 10 are the first version (one role for each unit). Section 11 replaced the roles by links and the tree by a graph; where they differ, section 11 and design.md describe the code.

## 1. Shared structure

- [x] 1.1 `shared/types.ts`: add `ExchangeRole` and `UnitRole`; remove `speechAct` and `speechActConfidence` from `Label` and `speechAct` from `RecheckField`
- [x] 1.2 `shared/exchanges.ts`: remove rounds, link kinds, reply windows, `buildChains`, `effPoints`, `isQuestion`, `sameSections`; add `exchangeView(units, roles)` (membership by following the pointers, exchanges, questions, verdict evidence, reactions to judge, role tags, replies of a unit) and `pointChains(points, view)` (tree of a point from the roles)
- [x] 1.3 `shared/label-edits.ts`: keep `topic`, `target`, `defenseType`, `answered`, `nonReply`; refuse `speechAct`, `repliesTo`, `followUp`, `points`, `title`; remove `effParent`, `effFollowUp`, `trimPointTitle`
- [x] 1.4 `shared/labels.ts`: role tags (問, 攻擊, 鋪陳, 回應, 反應), the names of the unit list column, three reaction kinds; remove the speech-act and link-kind names
- [x] 1.5 Tests for 1.2 and 1.3 (`test/exchanges.test.ts`; remove `test/link-kinds.test.ts`)

## 2. Exchange pass

- [x] 2.1 New `server/exchanges.ts`: the measured system prompt, the transcript with cue marks, the turn request (transcript cached), the check (units once and in order, roles, `asks`, context, pointers at earlier units of another speaker), one retry with the reasons, role none for what still fails, cue to unit mapping, the unit transcript for the recheck
- [x] 2.2 `server/mock.ts`: roles from the turn order (`mockRoles`); remove `mockHostAct`, `mockLinks`, `mockPoints`, the speech act of `mockClassify`, `moves_on`
- [x] 2.3 `server/settings.ts`: `EXCHANGE_MODEL` and `EXCHANGE_CONCURRENCY` replace `LINK_MODEL` and `LINK_CONCURRENCY`
- [x] 2.4 Remove `server/reply-links.ts`, `test/reply-links.test.ts`, `scripts/measure-links.ts`, `scripts/measure-points.ts`
- [x] 2.5 Tests for the check, the retry and the mock roles (`test/exchange-pass.test.ts`)

## 3. Points from exchanges

- [x] 3.1 `server/discussion-points.ts`: the grouping request (exchanges in, points with parts out), the check against the exchanges, the fallback for exchanges and units left out, one point for each exchange without the model
- [x] 3.2 Tests (`test/discussion-points.test.ts`)

## 4. Jev and the recheck

- [x] 4.1 `server/questions.ts` and `server/jev.ts`: remove the speech-act question and the host pass; the `answered` instruction (reply from several moments, most parts); the reaction question with three choices
- [x] 4.2 `server/recheck.ts`: no speech act; the transcript without host tags; names for reactions

## 5. The analysis job

- [x] 5.1 `server/analysis.ts`: the passes of design D5, `roles` saved after every turn, continue sends only the turns without roles, `reactions`, `meta.exchangeModel` and `meta.modelCost`, no `sections`, no `hostActs`, no `replies`; mode `replies` clears roles, points, judgments and reactions
- [x] 5.2 `routes/api/config`, `routes/api/runs/[id]/overrides`, `server/assignment.ts`: no link fields; the exchange model in the config
- [x] 5.3 Tests of the job (`test/analysis-exchanges.test.ts`, `test/analysis-replies.test.ts`, `test/analysis-recheck.test.ts`, `test/analysis.test.ts`, `test/analysis-versions.test.ts`)

## 6. Publishing and the public site

- [x] 6.1 `shared/publish.ts` and `server/publish.ts`: bundle version 3 with `roles` and `reactions`
- [x] 6.2 `src/public/lib/adapt.ts` and `PublicAnalysis.svelte`: read the roles through `exchangeView`
- [x] 6.3 Tests (`test/publish.test.ts`, `test/publish-server.test.ts`, `test/components/public-analysis.test.ts`)

## 7. The app pages

- [x] 7.1 `client/app.svelte.ts`: `roles`, `reactions`, the derived exchange view and point chains; remove `hostActs`, `replies`, `followUps`, point edits, `repliesStale`; progress texts; estimates (`shared/estimates.ts`: one request for each turn of every speaker, no host pass)
- [x] 7.2 `shared/explore.ts`, `client/explore-source.ts`, `shared/attacks.ts`: tree rows, role tags, line details and replies of an attack from the exchange view
- [x] 7.3 `PointsTab.svelte` read-only with the verdict menu; remove `PointPicker.svelte`
- [x] 7.4 `SentenceList.svelte`: column 交鋒 (text), no speech-act menu
- [x] 7.5 `ExplorePage.svelte`, `ChainMode.svelte`, `Stats.svelte`, `Results.svelte`, `AnalysisPanel.svelte`: role tags, line card, no out-of-date notice
- [x] 7.6 `client/export.ts`: columns `exchange_role`, `asks`, `points_at`, `reaction`
- [x] 7.7 `SettingsPage.svelte` and the home page note: the new names
- [x] 7.8 Component tests and page tests that read the changed parts (`test/components/*`, `e2e/*`)

## 8. Documents

- [x] 8.1 `AGENT.md`: the passes of step 4, the files, the settings
- [x] 8.2 `scripts/measure-exchanges.ts`: use the prompt, transcript and check of `server/exchanges.ts`; remove `--baseline`

## 9. Verification

- [x] 9.1 `npm run check` and `npm test` pass
- [x] 9.2 `npm run test:e2e` passes
- [x] 9.3 Measure on TVBS with the app's code: the exchange pass scores as the experiment did, and the verdicts with the new `answered` wording are not worse than 21 of 27
- [x] 9.4 Run a mock analysis of the sample in the app and read the 討論點 tab

## 10. After the owner's review (2026-11-16)

- [x] 10.1 Save the turns whose answer fails the check twice (`meta.exchangeFailed`: turn, speaker, units) and show the line `#exchange-failed` on the analysis card; not in the bundle
- [x] 10.2 Rename the button to 「只重做交鋒分析」 and the mode `replies` to `exchanges` (route, client, ids, tests, AGENT.md)
- [x] 10.3 Delete `test/fixtures/tvbs-links-2026.json` (nothing reads it)
- [x] 10.4 Measure three more times and write the four runs in design.md
- [x] 10.5 `npm run check`, `npm test` and `npm run test:e2e` pass

## 11. Links, issue points and the graph (owner's review, 2026-11-21)

- [x] 11.1 `shared/types.ts`: `UnitLink` (`asks`, `replies` with `spans`, `setup`) and `ReplyLink` replace `UnitRole`; `analysis.json` saves `links`
- [x] 11.2 `server/exchanges.ts`: the link prompt (principles only, no example of one debate; procedure words reply to nothing), cue to unit and cue to sentence position, `validateTurn` keeps the valid parts, `exchangeTurn` returns the units whose part had the wrong form
- [x] 11.3 `shared/exchanges.ts`: `exchangeView(units, links)` (`parents`, `children`, `setupOf`, `replyKind`, `isQuestion`, `repliesTo`, `questionFor`, `tracks` by the direct-reply rule, `evidence`, `reactions`) and `pointChains` (reply, setup and `via` lines, layers, `refs` to other points)
- [x] 11.4 `server/mock.ts`: `mockLinks` replaces `mockRoles`
- [x] 11.5 `server/discussion-points.ts`: `issuePoints` (one request divides all the tracks, also the tracks of one unit, by matter), `validateIssues`, units left out, `withContext`, subset points dropped, `cutTitle`; `plainPoints` without the model
- [x] 11.6 `server/analysis.ts`: the passes save `links`; the point pass calls `issuePoints`; mode `exchanges` clears links, points, judgments and reactions
- [x] 11.7 `shared/explore.ts`: `stackGraph` (stack = turn and parent stacks), `layoutGraph` (layers, separate groups one below the other, lanes for long lines, floor of a layer), `graphPath`, `markSpans`
- [x] 11.8 New `TrackGraph.svelte` and `PointsTab.svelte`: boxes, lines, stacks, hover marks the answered sentences, three lines and 「全文」, verdict menu on the question box, verdict or reaction kind on a line, 「↖ 回頭提」 buttons, adaptive box width, opens centred on the first box
- [x] 11.9 `shared/publish.ts` (bundle version 4 with `links`), `src/public/lib/adapt.ts`, `client/export.ts`, `shared/attacks.ts`, the explore panel: read the links
- [x] 11.10 Tests: `test/exchanges.test.ts`, `test/exchange-pass.test.ts`, `test/discussion-points.test.ts`, `test/explore.test.ts`, `test/analysis-*.test.ts`, `test/components/points-tab.test.ts`, `e2e/explore.spec.ts`
- [x] 11.11 Analyze the TVBS debate and a second debate (three candidates) with the app; the owner reads the 討論點 tab of both and accepts the result (2026-11-22)

## 13. No role tags; one scroll in the 討論點 tab (owner's review, 2026-11-22)

- [x] 13.1 `shared/exchanges.ts`: remove `RoleTag`, `ROLE_TAGS`, `tagOf`; keep `replyKind` (response, reaction or null) for `evidence`, `reactions`, the bundle, `chainTree` and `edgeDetail`
- [x] 13.2 `shared/explore.ts`, `shared/labels.ts`, `api/config`, `server/questions.ts`, `public/lib/adapt.ts`: no `TreeRow.role`, no `EdgeDetail.kind`, no `ROLE_TAG_LABELS`, no `ROLE_LABELS`
- [x] 13.3 `TrackGraph.svelte`, `ChainMode.svelte`, `ExplorePage.svelte`: no role chip; the line card says 「↓ 回應」
- [x] 13.4 `SentenceList.svelte`, `Results.svelte`, `client/export.ts`: no 交鋒 column, no `exchange_role` column
- [x] 13.5 `TrackGraph.svelte`: no vertical scroll of the graph; the strip `#replied-strip` for replied-to boxes that are out of the window (click scrolls to the box and outlines it, Escape closes it)
- [x] 13.6 `PointsTab.svelte`: the list of points is sticky below the site header; picking a point while scrolled down scrolls back to the start of the point
- [x] 13.7 Tests: the tag assertions become `replyKind` assertions or "no `.role` element"; `e2e/explore.spec.ts` checks the single scroll and the strip
- [x] 13.8 `AGENT.md` and this change describe 13.1 to 13.6

## 12. Open after the owner's acceptance

- [x] 12.1 `AGENT.md`: describe the links, `issuePoints`, the graph helpers and `TrackGraph.svelte`
- [x] 12.2 Wording that still names the roles or the grouping of exchanges: the home page note, the description of `EXCHANGE_MODEL` in `server/settings.ts`, the comments in `shared/estimates.ts` and at the top of `server/discussion-points.ts`
- [x] 12.3 Remove `scripts/measure-exchanges.ts` and `test/fixtures/tvbs-exchanges-2026.json` (they measured the roles; the script had 5 type errors in `npm run check`)
- [x] 12.4 `npm run check`, `npm test` and `npm run test:e2e` pass after 12.1 to 12.3 (one e2e test, `e2e/source.spec.ts` line 84, failed in some full runs before and passed alone; cause not found)
