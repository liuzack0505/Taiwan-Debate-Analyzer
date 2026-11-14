# Proposal

## Why

A chain is now every unit that the reply links connect. A reply often answers one thing and starts a different thing, so one chain holds several discussion points: in the TVBS run the 松山機場 chain ends at AI 紅利 and 再約辯論, and 營養午餐 is in three chains. The owner wants one discussion point in one connection, and wants to correct the connections in step 4, not in the explore page.

## What Changes

- The analysis gets a new pass after the reply links: one request to the link model with the whole transcript gives the **discussion points (討論點)** of the debate. Each point has a short title and the units that are about that one thing, also when the units are far apart. A unit that speaks about several things, or replies to several, is in each of those points. A host or media turn with several sub-questions gives one point for each sub-question.
- **BREAKING**: a chain is one discussion point, not the set of units that the reply links connect. The reply links stay and still give the link kinds, the answer judgments, the follow-ups and the replies of an attack. In a point, a unit is shown under the unit that it replies to only when that unit is in the same point.
- The user can correct the points: put a unit into a point, take it out of a point (a unit can be in several points or in none), and change a title. The corrections are saved apart from the model's values.
- The results of step 4 (逐句分類) are in three tabs: 統計, 單位 and 討論點. The 討論點 tab is where the user corrects the points, the wrong reply links (「這不是回應」) and the answer verdicts.
- **BREAKING**: the explore page shows the points read-only. Its 回應鏈 tab is named 討論點 and has no control to remove a link or to change a verdict.
- The arrows of the explore panel step through all points when no unit is chosen. After a click on a unit, they step through only the points that hold that unit.
- The published bundle holds the points. The public explore page is the same component, so it shows the same points with the same arrows.
- The downloaded CSV and JSON give the point of each unit.
- A run that was analyzed before this change has no points. The owner does the reply passes again (no code reads the old shape).

## Capabilities

### New Capabilities
- `discussion-points`: how the system finds the discussion points of a debate, checks them, lets the user correct them in step 4, and what a connection is.

### Modified Capabilities
- `reply-chains`: a chain is not made from the links any more; the page control for a wrong link moves to step 4.
- `debate-explorer`: the chain mode shows discussion points, is read-only and steps through the points of a clicked unit.
- `app-shell`: the results of step 4 are in three tabs.
- `analysis-runs`: the reply passes include the discussion points; a correction can be the points of a unit or the title of a point; the link cost includes the point request.
- `analysis-publishing`: the bundle holds the discussion points.

## Impact

- Server: new `src/lib/server/discussion-points.ts`; `analysis.ts` (new pass, continue, replies mode), `mock.ts`, `settings.ts` (description), `routes/api/runs/[id]/overrides`.
- Shared: `exchanges.ts`, `explore.ts`, `label-edits.ts`, `estimates.ts`, `publish.ts`, `types.ts`.
- Page: `Results.svelte` (tabs), new `PointsTab.svelte` and `VerdictChip.svelte`, `explore/ChainMode.svelte`, `explore/ExplorePage.svelte`, `explore/ExplorePanel.svelte`, `client/app.svelte.ts`, `client/explore-source.ts`, `client/export.ts`; public `adapt.ts`.
- `analysis.json` gets `points`; `edits` gets `points` (unit keys, the list of point ids of the unit) and `title` (point keys). The bundle gets `points`.
- One more OpenRouter request for each analysis (measured: about US$0.012 and 80 s with Claude Haiku 5.5 on a two-hour debate).
- Documents: `AGENT.md`, `README.md`, `README.en.md`, `experiment.md`; new `scripts/measure-points.ts`.
