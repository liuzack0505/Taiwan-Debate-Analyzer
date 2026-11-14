# Proposal

## Why

Jev gives each answer a confidence, and many answers in step 4 are not sure. In the TVBS run, at the 信心門檻 of 50 %, 150 of 267 candidate units have at least one classification field below it, and 35 of 55 answer judgments are below it (one is 0.04). Jev sees only four units before and two after, so a rhetorical attack such as 「你對同一件事情都會有不同的標準」 becomes a question that a rival "did not answer". The link model already reads the whole debate cheaply with a cached transcript, so it can choose again where Jev is not sure.

The explore panel also shows verdicts on each tree row, on the point card and in the point list, and a legend. The panel becomes crowded, and the line card on the canvas already shows the same verdict.

## What Changes

- Step 4 gets three recheck passes. Each one sends the answers of Jev that are below the 信心門檻 to a recheck model (`RECHECK_MODEL`, default Claude Haiku 5.5) with the whole transcript, cached, and asks it to choose again from the same choices:
  - after the host acts: the classification fields of each candidate unit that are below the threshold (category, topic, target, defense type, speech act). The other fields keep Jev's answer.
  - after the answer judgments: the judgments whose answered value is below the threshold (answered and the type of non-reply).
  - after the follow-ups: the follow-up kinds below the threshold.
- The answer of the recheck model replaces Jev's answer for that field. Jev's answer and its confidence are kept beside it, and the results show which answers the recheck model chose.
- The threshold is the 信心門檻 setting that the 建議複查 notice already uses. An analysis saves the value that it used.
- The settings page gets a model row for the recheck model. The cost of the recheck requests is added to the saved OpenRouter cost of the analysis.
- In mock mode or without an OpenRouter key, the recheck passes send nothing and Jev's answers stay.
- The 討論點 tab of the explore panel shows no answer verdict at all: no chip on the tree rows, no summary on the point card and in the point list, and no legend. The line card on the canvas still shows the verdict, and so does the 討論點 tab of step 4.

## Capabilities

### New Capabilities
- `confidence-recheck`: which Jev answers count as not sure, how the recheck model chooses again for them, how its answers are checked, saved and shown, and how the passes continue after a stop.

### Modified Capabilities
- `analysis-runs`: the step-4 passes include the three recheck passes; the saved OpenRouter cost includes the recheck requests; doing only the reply passes again also does the recheck of the judgments and follow-ups again.
- `app-settings`: the models section has a row for the recheck model.
- `debate-explorer`: the point tree of the panel shows no verdicts; the hover card of a unit shows when the recheck model chose the category or the topic.

## Impact

- `src/lib/server/analysis.ts` (the pass order, saved settings, resume), a new `src/lib/server/recheck.ts` (prompt, request, check), `src/lib/server/questions.ts` (the criteria stay the single source and the recheck prompt reads them), `src/lib/server/settings.ts` (`RECHECK_MODEL`), `src/lib/shared/types.ts` (the Jev answer kept beside a re-chosen field).
- Explore page: `src/lib/components/explore/ChainMode.svelte`, `src/lib/shared/explore.ts` (`unitCard`).
- Step 4: the unit list (`SentenceList`) and the progress text of the new phases.
- `analysis.json` gets new fields. Old runs are not migrated (no compatibility code, see AGENT.md); they show Jev's answers until the owner analyzes them again.
- OpenRouter: more requests per analysis; the cost is recorded.
