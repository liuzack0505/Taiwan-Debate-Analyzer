# Proposal

## Why

The analysis has two parts. Pass 1 classifies every candidate unit with Jev (about 700,000 tokens for a two-hour debate). The reply passes (the acts of the host units, the reply links, the answer judgments and the follow-ups) come after it and cost much less. Today you cannot do the reply passes again alone. After a change of a prompt or a model, you must restart the whole analysis, and Jev classifies every unit again.

A change of a section kind has the same problem. The sections are part of the speaker assignment, so a kind change completes the speaker step again and resets every later step: the unit step becomes pending and the analysis is deleted. But only the reply passes use the sections (and the statistics, which read the sections when the page shows them). The units and the pass-1 labels do not change.

## What Changes

- New analysis mode `replies` (`POST /api/runs/:id/analysis { mode: 'replies' }`). It keeps the units, the grouping, the fingerprint, the pass-1 labels and the user's corrections, and does the host acts, the reply links, the answer judgments and the follow-ups again. It sends no classification request. It can be cancelled, and a cancelled or failed run continues with mode `continue`, which does only the missing parts.
- The analysis saves the sections that its reply passes used.
- A speaker save that changes only the section kinds (the same speakers, turn points and candidates) does not complete the speaker step again. The unit step, the analysis and the summary stay as they are. The reply results stay visible and the page marks them as out of date, because the saved sections of the analysis are different from the current sections.
- A continued analysis whose sections are different from the current sections does the link, answer and follow-up passes again with the current sections.
- Finishing an analysis that classified nothing (mode `replies`, or a continue that only had reply passes left) keeps the policy summary, because the summary uses only the labels. A restart deletes the summary when it starts.
- UI: the analysis card has the button 「只重做回應分析」 with its estimate (Jev for the reply passes and the reply links), disabled while a job runs. The card and the results show a notice when the sections changed after the reply analysis. A kind change in the speaker step no longer asks for a confirmation and no longer clears the analysis.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `analysis-runs`: the reset rule after a speaker save (a kind-only change keeps the later steps), the new mode that does only the reply passes, continue after a kind change.
- `debate-sections`: a kind change marks only the reply results as out of date.
- `app-shell`: the analysis card offers 「只重做回應分析」 and shows the out-of-date notice.
- `policy-summary`: an analysis that did only the reply passes again keeps the summary.

These deltas are written against the requirements as they are after the change `link-replies-with-haiku` (not archived yet, already in the code). That change does not touch the requirements that this change modifies.

## Impact

- Code: `src/lib/server/analysis.ts` (mode, sections snapshot, summary kept), `src/lib/server/runs.ts` (complete a step without a reset of the later steps), `src/lib/server/assignment.ts` (the speaker comparison without the sections), `src/lib/shared/exchanges.ts` (`sameSections`), `src/lib/shared/estimates.ts` (Jev estimate of the reply passes), `src/lib/client/app.svelte.ts`, `AnalysisPanel.svelte`, `Results.svelte`, the analysis route.
- Data: `analysis.json` gets `sections`. Old analyses have none, so the page shows them as out of date when the run has sections (no compatibility code, AGENT.md).
- External: mode `replies` sends the Jev requests of the reply passes and the OpenRouter link requests (about US$0.06 for the TVBS debate), and no classification request.
- Tests: analysis job tests with a fake Jev that counts classification requests, speaker save tests, an e2e test of the kind change and the button.
- Docs: AGENT.md.
