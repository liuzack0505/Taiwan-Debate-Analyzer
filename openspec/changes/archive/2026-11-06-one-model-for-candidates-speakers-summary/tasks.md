# Tasks

## 1. One model

- [x] 1.1 In `src/lib/server/speakers.ts`, set `DEFAULT_MODEL` to `anthropic/claude-haiku-5.5` and change the comments above it and in `chat()` that say the default is the free Nemotron model. Say in the comment that `modelName()` is the one model for finding candidates, the turn model and the summary.
- [x] 1.2 In `src/lib/server/turn-names.ts`, remove `DEFAULT_TURN_MODEL` and `turnModel`, and use `modelName()` from `speakers.ts` for the request and for the returned `model`.
- [x] 1.3 In `src/lib/server/policy-summary.ts`, remove `summaryModel` and use `modelName()`; in `src/lib/server/summary-job.ts`, use `modelName()` for the saved model and change the `SUMMARY_CONCURRENCY` comment so that it does not name a free model.
- [x] 1.4 In `src/routes/api/config/+server.ts`, remove `speakers.turnModel`; `speakers.model` stays (`modelName()` when there is a key).
- [x] 1.5 In `scripts/measure-turns.ts`, set `OPENROUTER_MODEL` from the argument and print `modelName()`.

## 2. Tests

- [x] 2.1 `test/app-settings.test.ts`: expect `speakers` to be `{ available: true, model: 'anthropic/claude-haiku-5.5' }`.
- [x] 2.2 `test/turn-names.test.ts` and `test/turn-names-server.test.ts`: use `OPENROUTER_MODEL` in place of `TURN_MODEL`; expect Haiku 5.5 when it is not set.
- [x] 2.3 `test/policy-summary.test.ts`: the summary uses `OPENROUTER_MODEL`, and Haiku 5.5 when it is not set. `test/unit-split.test.ts`: the split model does not change when `OPENROUTER_MODEL` is set (in place of `SUMMARY_MODEL`).
- [x] 2.4 Add one test that sets `OPENROUTER_MODEL` once and checks that finding the candidates, the turn model and the summary all send that model.

## 3. Documents

- [x] 3.1 `.env.example`: one `OPENROUTER_MODEL` line for the three steps (default Claude Haiku 5.5; about US$0.0002 to find candidates, US$0.012 for the speakers, US$0.005 for the summary per run); remove `TURN_MODEL` and `SUMMARY_MODEL`.
- [x] 3.2 `README.md` and `README.en.md`: name the one setting and its default in the candidate, speaker and summary steps; change "a free model is often rate-limited" to "the model is rate-limited".
- [x] 3.3 `AGENT.md`: change the default model in the `speakers.ts` row, and the `turn-names.ts` and `policy-summary.ts` rows.

## 4. Fixes found while checking

- [x] 4.0a Step 2 shows `#speakers-note` again: it names the one model from `/api/config` and what it reads (the voice text, the candidates, the moderator and the description); with no key it says no suggestions are made. On the owner's request it does not say that the text goes to OpenRouter.
- [x] 4.0b Step 3: the unit count line is on one line again, so it does not show an extra space ("3 輪還沒切").

## 5. Check

- [x] 5.1 Run `npm run check`, `npm test` and `npm run test:e2e`. All pass.
- [x] 5.2 With the real key and no `OPENROUTER_MODEL`, start a new run of the TVBS video, ask for speaker suggestions, and make the summary. Verify: the candidates are 蔣萬安 and 沈伯洋, the suggestions match the measured numbers (`scripts/measure-turns.ts`), the summary has directions for both candidates, and `summary.json` records `anthropic/claude-haiku-5.5`.
