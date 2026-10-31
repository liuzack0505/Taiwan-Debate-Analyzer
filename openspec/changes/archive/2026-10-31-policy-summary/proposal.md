## Why

The analysis tells the user how much each candidate self-promotes, attacks and defends, and whether a sentence is about policy or character. It does not tell the user what the candidate's policies actually are. A policy sentence is already labelled by Jev (`topic = policy`), but the user still has to read dozens or hundreds of sentences per candidate to see the platform. Jev cannot write text. This is item 1 of the owner's roadmap in `AGENT.md`: use a generative LLM to summarize each candidate's platform.

## What Changes

- **A fourth step of a run, "政見摘要" (`summary`), after the analysis.** It has its own state (pending, running, done, failed) and its own result file `summary.json`, and it appears in the run list and the run bar like the other steps. It stays pending until the user starts it: a "產生政見摘要" button in the results (and the run bar's "從這一步繼續") is the only way it runs. It is offered when the analysis is complete.
- **Which sentences are sent, per candidate:** the candidate's own sentences whose topic is policy and whose effective category is self-promotion (their plans and record) or defense (answers to criticism of their own record). Attacks on others are left out. "Effective" means after the user's manual category fixes. The sentences of one candidate go to the model together, one request per candidate, through OpenRouter.
- **The result per candidate:** at most **three main policy directions**; each direction has a short title and **several sharper ideas** (specific proposals), at most five; each idea cites the sentences it was taken from, shown as timestamps that seek the video and as the sentence text, so the user can check an idea against what was said. Ideas that cite no sentence are discarded, so the summary only states what the candidate said.
- **A server job, like the analysis:** the page polls its progress, it keeps running if the page closes, and it can be cancelled. Each candidate's result is saved as soon as it is done, so one failing candidate does not lose the others. If some candidates fail, the step is failed with the finished ones kept, and the user can retry only the missing ones or redo all.
- **It never touches the analysis:** the summary has its own file and step; a failed or cancelled summary leaves the analysis step and every label, link and statistic exactly as they were. Because it is the last step, redoing the analysis or changing the speakers discards the summary like any later step, and those changes are refused while the summary is running.
- **Out of date after manual fixes:** the summary remembers which sentences it was made from. When the user changes categories by hand and the sentences that would be sent are different, the page marks that candidate's summary "out of date" and offers to make it again. The old text stays visible until then.
- **Disclosure:** the page says that the candidate's policy sentences are sent to OpenRouter and its model provider.
- Out of scope: summaries of attacks, of character sentences or of what a candidate said about others; comparing candidates or debates; editing the summary by hand; making the summary automatically; a different model per candidate; streaming the text while it is written.

## Capabilities

### New Capabilities
- `policy-summary`: which sentences are summarized, the shape of the result (three directions, sharper ideas, each with citations), the button and the server job, saving per candidate, retry, staleness and disclosure.

### Modified Capabilities
- `analysis-runs`: a run has a fourth step (the summary), shown in the run list and reset when an earlier step is redone; "Three recorded steps" becomes "Four recorded steps".

## Impact

- Code: `src/lib/server/runs.ts` and `src/lib/shared/types.ts` (the `summary` step, its file, old runs read with a pending summary step), a new `src/lib/server/policy-summary.ts` (prompt, validation, job), a pure `policyInputs` in `src/lib/shared/` used by the server and the page, endpoints under `src/routes/api/runs/[id]/summary/`, `src/lib/server/state.ts` (a new in-memory job map), refusals in the analysis start and the speaker save while a summary runs, a new `PolicySummary.svelte` in the results, `RunList` and the run bar (four steps), `app.svelte.ts`, the JSON export, tests (Vitest, component, Playwright), `AGENT.md`, the READMEs, `.env.example`.
- Dependencies: none. The existing OpenRouter `chat()` is reused.
- Cost: one request per candidate with only that candidate's policy sentences (typically a few thousand tokens); with the default free model it costs nothing, with a paid `SUMMARY_MODEL` it is cents per debate.
- Data: a new optional `summary.json` in the run folder; runs saved with three steps stay valid and show the summary step as pending.
