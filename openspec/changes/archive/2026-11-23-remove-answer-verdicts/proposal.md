# Proposal

## Why

The analysis asks Jev to judge each answer (有回答, 隱含回答, 沒有回答, with 12 kinds of non-reply) and each reaction (接受回答, 質疑回答, 再問一次), and then asks the recheck model about the answers that are not sure. These two steps add cost, time and many parts to the app (a table, tags, a menu, a legend, corrections, export columns), and the owner does not want them. The reply links and the discussion points already show who replied to whom; the reader can judge the answers.

## What Changes

- **BREAKING** The analysis makes no answer judgment and no reaction kind. The Jev steps `answer` and `reaction` and their two recheck passes are removed. After the classification, the analysis does only the link pass and the discussion points.
- **BREAKING** The labels 有回答 / 隱含回答 / 沒有回答, the 12 kinds of non-reply, and 接受回答 / 質疑回答 / 再問一次 are removed from the app, the public site and the settings data.
- The 交鋒 section of the 統計 tab, with its table, is removed from step 4, from the public analysis page and from the 討論點 tab of the explore panel.
- The 討論點 tab of step 4: a row of the list shows the number, the title and the number of units. A box of the graph shows no reaction kind and no verdict menu. A line shows no tag. The legend of the verdict icons is removed.
- The explore page: the line card shows the two units only.
- **BREAKING** The user cannot correct a verdict. A correction request with a judgment key is refused.
- **BREAKING** The downloads have no verdict column or file part and no `reaction` column. The `asks` and `points_at` columns stay.
- **BREAKING** The published bundle has format version 5, with no judgments and no reactions. The owner publishes each debate again.
- 「只重做交鋒分析」 does the link pass and the discussion points only; its estimate has no Jev part.
- Stored runs: the new code does not read saved judgments or reactions. No migration.
- Not changed: the reply links, `asks`, `setup`, the tracks, the discussion points and their graph, the attack panel, the recheck of the classification.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reply-classification`: all requirements are removed (the capability has no behavior left).
- `exchanges`: no response/reaction split; the readers of the links and the downloads have no verdict and no reaction.
- `confidence-recheck`: only the classification is rechecked.
- `analysis-runs`: the saved analysis, the reply passes and the manual corrections have no judgment and no reaction.
- `analysis-publishing`: the bundle has no judgment and no reaction.
- `app-shell`: no exchanges table; the 統計 tab and the estimate of 「只重做交鋒分析」 change.
- `public-site`: no exchanges panel on the analysis page; no verdict on the explore page.
- `debate-explorer`: no exchange table in the panel; the line card shows no verdict and no reaction.
- `discussion-points`: no verdict summary, menu, legend or tag; no reaction kind on a box.
- `debate-sections`: wording only (the verdicts no longer exist).

## Impact

- Server: `src/lib/server/analysis.ts`, `jev.ts`, `questions.ts`, `recheck.ts`, `mock.ts`, `publish.ts`; shared: `exchanges.ts`, `explore.ts`, `label-edits.ts`, `labels.ts`, `publish.ts`, `estimates.ts`, `types.ts`.
- Client: `app.svelte.ts`, `export.ts`, `explore-source.ts`; components `Exchanges`, `VerdictChip`, `VerdictLegend` (deleted), `PointsTab`, `TrackGraph`, `Stats`/`Results`, `AnalysisPanel`, `explore/ChainMode`, `explore/ExplorePage`, `explore/ExplorePanel`; `app.css`.
- Public site: `src/public/lib/adapt.ts`, `PublicAnalysis.svelte`; the example bundles are built again.
- `/api/config` gives no `answered`, `nonReply` or `reaction` labels.
- Tests (unit, component, e2e), `README.md`, `README.en.md`, `AGENT.md`.
- Cost: an analysis sends about 1,700 Jev tokens less for each judged question and 1,800 less for each reaction, and no recheck request for them.
