# Design

## Context

Step 4 (`runJob` in `src/lib/server/analysis.ts`) runs: classify (Jev) → host acts (Jev) → reply links (link model) → discussion points (link model) → answer judgments (Jev) → follow-ups (Jev). Each pass saves after a batch and a continue does only what is missing. The link and point passes already send the whole transcript to the link model (`linkTranscript`, `linkIndex`, `chatFull`, `parseJsonLoose` and the `deps.chatFn` seam for tests). All Jev questions and their choices live in `src/lib/server/questions.ts`. The 信心門檻 (`LOW_CONFIDENCE`) is read by the page for the 建議複查 notice only. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- Choose again, with the whole debate in view, only for the answers that Jev is not sure about.
- Make the new value flow through every later pass and every reader (stats, links, explore, export, publish) without changing those readers.
- Keep Jev's answer so that the owner can see what changed.

**Non-Goals:**
- Not a second opinion on answers that Jev is sure about, and no voting between two models.
- No change to the Jev questions or the reply-link and point prompts.
- No setting of its own for the threshold; no recheck of the host acts (only 1 of 92 is below 50 % in the TVBS run).

## Decisions

**D1. One module, one prompt shape for three kinds of item.** `src/lib/server/recheck.ts` builds the request from the Jev question builders (`buildClassifyQuestions`, `buildAnswerQuestions`, `buildFollowUpQuestion`), so the instructions and choices stay in `questions.ts` and the two models are never asked different questions. The user message has two parts, as in `buildLinkMessages`: the transcript (cache marked) and the batch. The answer is JSON `{"items":[{"id", "answers":{<question id>:<choice>}}]}`.
*Alternative:* a separate prompt text with its own wording. Rejected: it can drift from the Jev criteria.

**D2. Whole transcript, not Jev's window.** The wrong answers come from the short context (`s115`). The cached transcript costs little after the first request (the link pass is about US$0.06 for a debate). *Alternative:* the same 4+2 units as Jev. Rejected: same blind spot.

**D3. Ask only the low fields; the other fields keep Jev's answer.** An item names its low fields only. For a judgment, `answered` and `non_reply_type` are asked together because the second depends on the first. *Alternative:* re-ask all five fields of a unit. Rejected: it spends tokens and lets the model overwrite fields that Jev knew well.

**D4. The final value replaces the normal field; Jev's value goes beside it.** Labels, judgments and follow-ups get `recheck: { <field>: <Jev value> }` (judgment: `{ answered, nonReply }`; follow-up: `{ kind }`). A key means "asked", also when the value did not change, so a continue skips it. The confidence stays Jev's, so the 建議複查 notice and the cards still show how sure Jev was. Readers use the normal field and need no change. *Alternative:* a separate `rechecked` map read by every consumer. Rejected: many readers would change.

**D5. Order.** Label recheck after the host acts and before the reply links, because the speech act and the category decide the link kinds, the questions to judge and the follow-up targets. Judgment recheck after the judgments; follow-up recheck after the follow-ups, whose inputs (links, windows) do not depend on the recheck of the judgments. The three have their own progress phases.

**D6. Batching and cost.** Batches of the configured batch size. The first request goes alone to write the cache, the others at the link concurrency, as the link pass does. The cost from OpenRouter is added to `meta.linkCost`.

**D7. Settings are read once.** `AnalysisSettings` gets `lowConfidence` and `recheckModel` (null in mock mode or without a key), read at the start, like `linkModel`. The page threshold (`app.config.lowConfidence`) is unchanged.

**D8. Explore panel.** All verdict displays are removed from `ChainMode.svelte`: the chips on the tree rows, the summary on the point card and in the point list, and the legend (the exchange table keeps its own counts and note). `chainTree` still places verdicts on rows because the step 4 tab (`PointsTab`) uses them for its menus. The line card already shows the verdict, so no new code is needed there.

## Risks / Trade-offs

- [The model changes a correct Jev answer] → Only answers below the threshold are asked, the Jev value is kept and shown, and the user's own correction still wins.
- [Cost grows with a high threshold] → At 50 % about 150 units in the TVBS run; the cost is saved and shown; measure it and write the result in `experiment.md`.
- [A bad JSON or a value outside the choices] → Check, ask once more, then keep Jev's value.
- [A judgment is rechecked against a link that the recheck of labels changed] → The label recheck runs first, so the windows are built from the final labels.
- [Old runs have no `recheck` fields] → They show Jev's answers. No compatibility code (AGENT.md).

## Migration Plan

No migration. New fields are optional. Roll back by deleting the recheck passes and the optional fields; saved runs keep working because the normal fields hold values.
