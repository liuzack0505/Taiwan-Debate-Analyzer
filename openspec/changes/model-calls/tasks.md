## 1. The seam, the helper and the gate in model-call.ts

- [x] 1.1 Rename `SpeakerError` to `ModelCallError` everywhere (19 files in `src`, `test`, `scripts`). Verify that `grep -r SpeakerError src test scripts` finds nothing, and that `npm run check` and the unit tests pass.
- [x] 1.2 Add the adapter seam: `ChatAdapter`, the OpenRouter adapter (always asks for usage), `setModelAdapter(fake) → restore`, and a test helper `test/helpers/model.ts` (`fakeModel(handler)` that installs a fake and records the requests). Verify with new `test/model-call.test.ts`: the fake gets the messages, the restore puts OpenRouter back, and the OpenRouter adapter sends `usage: { include: true }` (with the existing fetch injection).
- [x] 1.3 Add `askChecked`. Verify in `test/model-call.test.ts`:
  - a bad answer is followed by a request holding base + the bad answer as `assistant` + the reasons;
  - a good first answer sends one request;
  - the best value is kept when the last answer is still bad;
  - the costs are summed;
  - a `ModelCallError` is rethrown with no re-ask;
  - a parse error reads 「不是 JSON」.
- [x] 1.4 Add `mockMode()` and `modelsOn()`, and make `isMock()` in `jev.ts` the classification-only gate. Verify a gate test: (MOCK, OpenRouter key, Jev key) × `modelsOn` / `isMock` gives the table in design.md decision 3.

## 2. Move each caller onto the helper and the seam

- [x] 2.1 `unit-split.ts` (`splitTurn`; remove `deps`, the `chatFn` option and the test-only `splitAll`), with `canSplit = modelsOn`. Verify `unit-split.test.ts` on the fake: a re-ask holds the bad answer, the fallback is unchanged, and the cost is returned.
- [x] 2.2 `turn-names.ts` (`nameTurns`), with `canName = modelsOn`. Verify `turn-names.test.ts` on the fake.
- [x] 2.3 `speakers.ts` (`identifyCandidates`): the gate is `modelsOn()`, and the cost is returned. Verify `speakers.test.ts` and `speakers-server.test.ts`.
- [x] 2.4 `policy-summary.ts` (`summarizeCandidate`): the cost is returned. Verify `policy-summary.test.ts`.
- [x] 2.5 `exchanges.ts`, `recheck.ts`, `discussion-points.ts` (`exchangeTurn`, `recheckBatch`, `issuePoints`; remove the test-only `titlePoints` if nothing else uses it), with `canExchange` and `canRecheck` = `modelsOn`. Verify `exchange-pass`, `recheck`, `discussion-points` and `analysis-recheck` tests on the fake. `TYPESAFE_API_KEY='test'` stays only where a test uses a fake Jev server; it no longer turns the language model on.

## 3. Save the cost with each step

- [x] 3.1 Save `modelCost` in `units.json`: summed per job, added to the kept cost in `changed`, from 0 in `all`. Verify in `units-job.test.ts`: 4 turns at US$0.001 each → 0.004; a `changed` run after a cancel adds to the earlier cost.
- [x] 3.2 Save `modelCost` in `speakers.json` for the first discovery plus the turn model, and add to it on suggest and rediscover. Verify in `speakers-server.test.ts` and `speakers-rediscover.test.ts`.
- [x] 3.3 Save `modelCost` in `summary.json`, with `continue` adding to the kept cost. Verify in `summary-job.test.ts`.

## 4. Gates seen by the user

- [x] 4.1 The summary refuses with 409 when `!modelsOn()`, saying why (no key or mock mode), and changes no state. Verify in `summary-job.test.ts` and `summary-server.test.ts`.
- [x] 4.2 Transcription in mock mode refuses the audio path with the mock-mode message, while a reference with times and punctuation still works. Verify in `transcript-server.test.ts`.
- [x] 4.3 Make the rediscover gate, `/api/config` (`speakers.available`) and the start log in `hooks.server.ts` use `modelsOn()` and `isMock()`. Verify that the `speakers-rediscover` tests and the config tests pass.

## 5. e2e and documents

- [x] 5.1 In `e2e/support.ts`, drop `MOCK=1` and leave `TYPESAFE_API_KEY` unset. Teach the fake `/chat` the unit-split, turn-model, recheck and point prompts by marker, and make it fail on an unknown prompt. Add the test-only `DEBATE_TEST_MOCK_REPLIES` switch (design decision 7), and make the HTTP test fakes use the same `basicAnswer`. Verify that `npm run test:e2e` passes (70 tests).
- [x] 5.2 Run `npm run check` and `npm test`. Verify that only the two existing failures remain (the `+layout.svelte` check error and the `public-home` card link test).
- [x] 5.3 Update the documents:
  - `AGENT.md`: `model-call.ts` (seam, `askChecked`, gates), `ModelCallError`, the `modelCost` fields, and what mock mode means.
  - `CONTEXT.md`: Mock mode and Keyword classifier.

  Verify that no line names `SpeakerError`, `deps.chatFn`, `TextChatFn` or `splitAll`.

## Workflow follow-up

- The owner reviews. Commit only when asked, on branch `refactor`.
- Archive with `/opsx:archive model-calls`.
