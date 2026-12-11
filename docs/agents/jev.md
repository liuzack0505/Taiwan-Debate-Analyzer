# Working with Jev

Jev is not an LLM. It never writes text. It returns typed answers with calibrated probabilities.

- Endpoint: `POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer <key>`,
  body `{model, state, questions}`. Response `{model, answers, usage}`.
- Question types: `noul` (yes/no → `noul` probability), `choice` (→ `choice`, `probabilities`,
  `confidence`), `score` (ordered levels → `score`, `confidence`). `choice` and `score` need `criteria`.
- The question **ID is not sent to the model**. Write the full question in `instructions`.
  Refer to state fields with backticks, e.g. `` `sentence` ``.
- All questions in one request are answered in parallel against the same state. Ask everything
  you might need in one call ("speculative fan-out") rather than chaining calls.
- Jev reads instructions literally. Every `choice` needs an exit option (`other`, `none`,
  `not_defense`). Describe situations in criteria, not degrees.
- Limits: about 32k tokens for state + one question, 64k for the whole request; up to 255 choice
  options. That is why each sentence is sent with only `CONTEXT_BEFORE` preceding and `CONTEXT_AFTER` following sentences. The exchanges (who asks, who responds, who reacts) need the whole debate, so they go to an LLM (`exchange-pass.ts`), not to Jev.
- Jev cannot count, do arithmetic or compare dates. Do that in code.
- Text inside the state can still steer answers. Candidates saying "我不是在攻擊誰" is a known risk.
- Pin the model (`JEV_MODEL`, default `jev-1.14.0`) so runs stay comparable. `JEV_ENDPOINT` can
  point at any API that accepts the same request format.
- Price is $0.042 per million input tokens, output free. A two-hour debate costs well under US$0.10.

To add a new per-sentence attribute: add a question in `buildClassifyQuestions()`, map its answer
in `classify()` in `src/lib/server/analysis/jev.ts`, add a mock value in `src/lib/server/analysis/mock.ts`, then use it in the result components (`Stats`, `SentenceList`) and the export.
