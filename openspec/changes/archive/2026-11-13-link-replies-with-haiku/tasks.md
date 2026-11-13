# Tasks

## 1. Building blocks

- [x] 1.1 Extend `chat` in `src/lib/server/speakers.ts`: `ChatMessage.content` can be an array of text parts; add `chatFull` (returns `{ content, usage }` with `usage.cost`), options `temperature: null` (left out) and `extra` body fields; `chat` returns only the text as before. Verify: a unit test sends parts with `cache_control` through a fake fetch and reads the cost; the existing speaker, turn-name, summary and unit-split tests pass.
- [x] 1.2 Add `LINK_MODEL` (models, default `anthropic/claude-haiku-5.5`) and `LINK_CONCURRENCY` (pipeline, 4, 1–12) to `src/lib/server/settings.ts`, and name the links in the OpenRouter key description. Verify: `test/settings*.test.ts` pass with the new rows; e2e `settings.spec.ts` passes.
- [x] 1.3 Add `buildHostQuestions()` to `questions.ts` (the measured question verbatim); remove `buildLinkQuestion`, `buildReplyQuestion`, `MAX_LINK_CANDIDATES`, `REPLY_RECENT`, `REPLY_QA`, `LINK_MIN_CONFIDENCE`. Verify: `test/questions.test.ts` checks the three host options; `npm run check` has no reference to the removed names.
- [x] 1.4 In `jev.ts` remove `link()` and `replyParents()`, add `hostActs()` (one request per host unit; mock → `mockHostAct`). In `mock.ts` remove the bigram linker and add `mockHostAct` and `mockLinks`. Verify: unit tests for `hostActs` with a fake Jev server (state and answer mapping) and for `mockHostAct`.

## 2. Rules (shared)

- [x] 2.1 In `src/lib/shared/exchanges.ts` add `debateRounds`, `exchangeView` (`openers`, `kindOf`, `followUpOf`), change `isQuestion` to use host acts, remove `hostAsks`, and make `questionsToJudge` and `followUpTargets` use the openers and the kinds. Verify: unit tests: a rhetorical question in an answer opens no window; a follow-up only in the same round; a closing statement is rebut; media answers; rounds A,B,A,B,B,A; statement questions that someone replies to are judged.
- [x] 2.2 In `src/lib/shared/attacks.ts` add `attacksOf` and make `attackPairs` take `parentOf` (replies = units of the target whose effective parent is the attack, any category). Verify: `test/attacks.test.ts` for a counter-attack reply, a corrected parent, and no replies for `other_actor`.
- [x] 2.3 In `src/lib/shared/explore.ts` replace `defends` in `edgeDetail` with `kind`. Verify: `test/explore.test.ts`.
- [x] 2.4 Add `linkEstimate` to `src/lib/shared/estimates.ts`. Verify: `test/estimates.test.ts`: 28,975 characters and 42 turns give about US$0.06; another model gives tokens only.

## 3. Reply links (server)

- [x] 3.1 Add `src/lib/server/reply-links.ts`: `linkModel`, `linkConcurrency`, `canLink`, `deps.chatFn`, `LINK_SYSTEM` (measured, verbatim), `linkTranscript`, `candidateTurns`, `buildLinkMessages`, `validateLinks`, `linkTurn`. Verify: unit tests: `cache_control` only on the transcript part, the transcript format (section lines, empty line between turns, host tags); `validateLinks` refuses later, same-speaker, non-question host and missing parents and a ritual with parents; `linkTurn` with a fake `chatFn` retries once with the reasons and keeps the valid parts after a second failure, keeps the first parent only, and sums the cost.
- [x] 3.2 Change `src/lib/server/analysis.ts`: passes classify → host → link → answer → followup; no stage 2 and no `links`; save `hostActs`, `meta.linkModel`, `meta.linkCost`; links per turn (first turn alone, then the pool), saved after each turn; continue skips done turns and host units; mock or no key → `mockLinks`. Verify: `test/analysis-exchanges.test.ts` (cancel in the link or answer pass, continue does not redo; every candidate unit has an entry; judgments for both candidates of a media question; follow-ups exist); a test with a fake `chatFn` checks the first turn is sent alone, the cost is summed and a continued job sends only the missing turns.
- [x] 3.3 `/api/config` gives `links: { model }` and drops `maxLinkCandidates`. Verify: `test/app-settings.test.ts` (with both keys: the default link model; with no keys: null).

## 4. Page, publish and public site

- [x] 4.1 `app.svelte.ts`: drop `links`, load `hostActs`, derive the exchange view (kinds), progress names 「判斷主持人和媒體的發言」「找出每個單位在回應誰 … 輪」; the analysis card estimate adds 「找回應連結粗估約 …」 when a link model is used. Verify: component test of the step head; e2e `analysis.spec.ts`.
- [x] 4.2 `Stats`, `AttackMatrix`, `AttackDetails`, `AttackMode`, `Results`, `ExplorePage`, `PublicAnalysis`: use `parentOf` instead of `links`; show the category of each reply; the line card shows 回答 / 追問 / 反駁. Verify: `test/components/attack-details.test.ts`, `test/components/explore.test.ts`, e2e `explore.spec.ts`.
- [x] 4.3 Export: drop `responds_to`, add `reply_kind`. Publish: drop `links` from the bundle (`shared/publish.ts`, `server/publish.ts`, `public/lib/adapt.ts`). Verify: `test/publish*.test.ts`, `test/public-build.test.ts`, e2e `public.spec.ts`, `publish.spec.ts`.
- [x] 4.4 Home note names the link step. The e2e fake OpenRouter answers link requests with valid JSON (the e2e app runs with `MOCK=1`, so it uses `mockLinks`; the fake is there for a run without mock). Verify: e2e passes; the explore e2e checks that the line card shows 反駁.

## 5. Measurement and docs

- [x] 5.1 Rewrite `scripts/measure-links.ts` to use `linkTranscript`, `buildLinkMessages`, `linkTurn`, `exchangeView` and `buildHostQuestions` of the app, keep `--rescore`. Verify: `--rescore` on a saved result runs with no service call.
- [x] 5.2 Run the measurement once for real (about US$0.07) and add an "app implementation" row to `experiment.md` section 8. Verify: precision, recall and type accuracy close to the measured 0.95 / 1.00 / 0.96, or the reason is found and written down. Result: 0.925 / 0.988 / 0.975 (first parent 0.919 / 0.981), US$0.066; the transcript is byte-identical to the measured one and the kinds are identical on all 29,904 pairs, so the gap is model variation.
- [x] 5.3 Update `AGENT.md` (file map rows for questions.ts, jev.ts, analysis.ts, mock.ts, reply-links.ts, exchanges.ts, attacks.ts, settings.ts, data shapes, flow) and `README.md`.

## 6. Checks

- [x] 6.1 `npm run check` has 0 errors, `npm test` and `npm run test:e2e` pass. Result: 0 errors, 510 unit tests, 63 e2e tests.
- [x] 6.2 `npm run build && npm start` in mock mode on a scratch `DATA_DIR`: load the sample, run the analysis, open the results and the explore page with no console errors. Result: attack panel shows replies with 防禦・淡化, the line card shows 反駁, the attack mode lists replies with their category, no console errors.
