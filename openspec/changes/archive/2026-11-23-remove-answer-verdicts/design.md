# Design

## Context

See proposal.md for the reason. Today the analysis job runs, after the link pass and the points: the Jev step `answer`, the pass `recheck-answers`, the Jev step `reaction` and the pass `recheck-reactions`. Their results (`judgments`, `reactions`) are saved in `analysis.json`, copied to the published bundle (format version 4), and read by the 統計 tab, the 討論點 tab, the explore page, the downloads and the public site. `exchangeView` in `src/lib/shared/exchanges.ts` computes `replyKind`, `questionFor`, `evidence()` and `reactions()` from the links only for these two steps.

## Goals / Non-Goals

**Goals:**
- Remove the two steps and each part of the code, the data and the pages that exists only for them.
- Keep the graph of a point, the tracks and the discussion points exactly as they are.

**Non-Goals:**
- No change to the link prompt or to `asks`. The tracks use `asks` (a question with no reply is a track; a question that only refers back starts a new track), and the owner decided on 2026-11-23 to keep the current split of the points.
- No new statistic in the place of the exchanges table.
- No code that reads the `judgments` or `reactions` of a stored run or of a bundle of version 4.

## Decisions

1. **Delete, do not hide.** The functions, types, labels, components, CSS classes and tests of the verdicts and the reactions are deleted. Alternative: keep the data and hide the pages. Refused, because the cost is in the model calls and the owner wants less code.
2. **`exchangeView` loses `replyKind`, `questionFor`, `evidence()` and `reactions()`; `judgmentKey` is deleted.** No caller is left. `isQuestion` stays (the tracks and the `asks` download column use it).
3. **A correction is only for a unit.** `parseEdits` refuses a key with `:`. `LabelEdit` loses `answered` and `nonReply`. A stored run that has such a correction is not migrated; the page does not read it. If the server refuses the saved edits of such a run on the next correction, the owner makes a new run (AGENT.md: no compatibility code for old runs).
4. **Bundle format version 5.** `BUNDLE_VERSION` goes from 4 to 5 and the bundle has no `judgments` and no `reactions`. The reader does not check the version (as today); a bundle of version 4 opens and its two extra fields are not read. The example bundles of the tests are made again from the fixtures.
5. **The 交鋒 section of 統計 is removed, in the app and on the public page.** `Exchanges.svelte` is deleted. The 統計 tab is the section filter, the composition, and the attack matrix with its panel.
6. **Progress phases.** The phases `answer`, `recheck-answers`, `reaction` and `recheck-reactions` are removed from the progress text. The analysis is complete after the points.
7. **Estimate.** `replyJevEstimate` is deleted. The line of 「只重做交鋒分析」 shows only the estimate of the exchange pass (nothing in mock mode or without a key).
8. **`reply-classification` spec.** All its requirements are removed by the delta. If the archive tool refuses an empty spec, the owner deletes `openspec/specs/reply-classification/` at archive.

## Risks / Trade-offs

- [A reader of the public site sees an old bundle of version 4 until the owner publishes again] → The page shows the links and the points of that bundle correctly; only the verdicts are not shown. The owner publishes again.
- [A hidden caller of a removed function] → `npm run check` (types) and the full test suite find it.
- [The saved corrections of verdicts are lost] → The owner accepted this.
