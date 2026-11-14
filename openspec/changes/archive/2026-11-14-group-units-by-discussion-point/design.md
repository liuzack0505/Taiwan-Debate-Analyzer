# Design

## Context

See proposal.md for the reason. Facts that shape the design:

- `replies` (one parent for each candidate unit, from one request for each candidate turn) is measured (precision 0.95, recall 1.00) and feeds `exchangeView` (link kinds), `replyWindows` (answer judgments), the follow-ups and `attackPairs`. It must not change.
- `buildChains` (`shared/exchanges.ts`) makes a chain from the connected units. `ExplorePage` calls it on the data of its `ExploreSource` (`client/explore-source.ts`); the app and the public site give a source each, and the page is the same component. `chainTree` and `chainRows` (`shared/explore.ts`) make the rows.
- A prototype on run `46c98b66` (359 units) sent the transcript of `linkTranscript` and a point prompt to Claude Haiku 5.5 in one request: 22 points, each about one thing, 162 units in a point, no unit in two points, US$0.012, 82 s, 37.9 K prompt tokens. With `max_tokens` 16000 and no limit on reasoning, the answer was cut (all 16000 tokens were reasoning). With `max_tokens` 40000 and `reasoning.max_tokens` 12000 it completed.
- The owner decided: one point over the whole debate; one point for each sub-question of a host or media turn; the explore page read-only; three tabs in step 4; a unit can be in several points; the arrows of the explore panel step through the points of the clicked unit, or through all points when no unit is chosen.

## Goals / Non-Goals

**Goals:**
- One discussion point in one connection, with a title.
- All corrections of connections in one place in step 4, with one control for each row.
- The explore page and the public page show the same points.

**Non-Goals:**
- No change to the reply links, the link kinds, the answer judgments or the follow-ups.
- No gold data for points in this change (the points are reviewed by reading; a gold file can come later).
- No new setting: the points use the link model.
- No control to choose another parent for a unit (the API accepts it, as before).
- No code that reads an analysis without `points`.

## Decisions

### One request for the whole debate, not one for each turn
The points need one consistent list over the debate. One request sees all units and gives each point once. Alternative: give each turn request a list of points. That needs a first request for the list and then 42 more answers that must agree with it; more cost and more ways to fail. Alternative: ask the model to cut each existing chain. That cannot join the same thing from two chains (營養午餐).

The request uses `linkTranscript` (the same lines as the link pass) and `LINK_MODEL`. It sends no temperature, `max_tokens` 40000, `reasoning: { max_tokens: 12000 }` and `usage: { include: true }`. The answer is `{"points":[{"title":"…","units":["s27","s49"]}]}`.

### Check, one retry, keep the valid parts
Same pattern as `linkTurn`. Rules: a unit exists and is not skipped; a unit can be in several points, and a unit listed twice in one point counts once; a host or media unit only when its act is question; a title is not empty (cut at 20 characters); a point has two units or more from two speakers or more. A point that fails the last rule is dropped and is not an error to retry for when the cause is a removed unit. On errors the system asks once more with the reasons, then keeps the valid points. Network and key errors fail the analysis (the pass runs again on continue).

### Points are saved as a list; ids are `p1`, `p2`, … in time order
`analysis.json`: `points: [{ id, title, units }]`. The pass is done when `points` exists (an empty list is a valid result). `continue` runs the pass only when `points` is missing; the `replies` mode removes `points` at the start; a continue after a section change redoes the pass with the links.

### Corrections reuse `edits`
- Unit key: `points: ['p3', 'p7']`, the whole list of the points of the unit after the correction, in point order; `[]` means no point. Kept only when it differs from the model's list for that unit. One list for each unit (and not one add or remove for each point) keeps the rule "equal to the model's value means no correction" simple, and 「復原」 is the removal of one key.
- Point key (`p3`): `title`. Kept only when it differs from the model's title.

`effPoints(points, edits, order)` gives the points with the corrections, units in time order: a unit with a `points` correction is in the listed points and in no other; a point keeps its id when all its units leave (the step 4 tab still lists it so the user can undo). The explore page, the bundle and the public page use only points with two units or more.

Alternative: save the corrected list of points whole. Rejected: the other corrections are all "differences from the model", and a redo of the reply passes must be able to drop them (the `replies` mode removes the `points` and `title` corrections because the new points have other ids).

### A point is shown as a `Chain`
`pointChains(points, parentOf)` gives `Chain & { title }`: `id` is the point id, `ids` the units in time order, `parent` only the links whose parent is in the same point. `chainTree` starts a tree at every unit with no parent in the point, in time order, so the existing rows, role tags and verdict placement work. `buildChains` stays for the mock points.

### Mock mode
`mockPoints` makes one point from each chain of `buildChains` on the mock links, with the first words of the first unit as the title. The sample then shows points with no service.

### Step 4 tabs
`Results.svelte` keeps the notices (out of date, replies out of date, partial) above a tab list: 統計 (`Stats`, `Exchanges`), 單位 (low-confidence notice, `SentenceList`), 討論點 (`PointsTab`). The tab is `app.resultsTab`, written to `?tab=` so a reload keeps the tab. The tab list uses `role="tablist"` with the arrow keys.

`PointsTab`: a list of points at the left (number, title, number of units, verdict summary; last row 「不在討論點的單位」) and the selected point at the right; in a narrow window the list is above the point. A unit row has: role tag, speaker, time (seeks as the unit list does), the text, the verdict menu, and one button 「討論點 N」 (N = the number of points of the unit) that opens a checklist of all points by number and title, with the points of the unit checked. A change of a checkbox is saved at once; a unit with no checked point is in no point. A row with a reply link in the point has 「這不是回應」. A changed row shows 已修改 and 「復原」 (back to the model's list). After a change a notice with 「復原」 (back to the list before the change) stays in view. The verdict chip and legend move from `ChainMode` to `VerdictChip.svelte` and `VerdictLegend.svelte`, used by both. The checklist is `PointPicker.svelte`.

### Explore page
`ExploreSource` gets `points` (the points with two units or more, as `Chain & { title }`); it loses `edit` and the `ExploreEdit` type, because no explore page changes data any more. The panel has no link to step 4 (owner decision: the user goes there by the step bar). `ChainMode` loses `onUnlink`, `onRestore`, `onVerdict`, `undo` and shows the title of the point. The tab label is 討論點.

The row 「‹ position ›」 steps through a set of points:
- No unit chosen: all points, in the loop statistics → 1 → … → n → statistics, as now.
- After a click on a canvas unit that is in a point: only the points of that unit (`pointsOf(unitId)`), position 「1 / 2」 and a line 「這個單位的討論點」. The selected point stays when the unit is in it; otherwise the first point of the unit is selected. With one point the row shows only the title. Escape or a click on empty canvas clears the unit and the point, and the row steps through all points again (owner decision: no button for it). A click on a unit that is in no point clears the selection, as now.

State in `ExplorePage`: `selected` stays `{ kind: 'chain', id }`; a new `scopeUnit: string | null` is set by `clickUnit` and cleared by `clear()`, a change of mode and a click in the list of points. Alternative: a separate mode for "points of a unit". Rejected: the owner asked for the same panel with the same arrows.

The public site needs no code of its own: the bundle gets `points` and `adapt.ts` puts them in its source.

### Estimate and cost
`linkEstimate` adds one request: the transcript as prompt tokens that are not cached (the system prompt differs from the link pass) and about 17 K output tokens. The cost that OpenRouter gives is added to `meta.linkCost`.

## Risks / Trade-offs

- [The model puts a unit in many points because the unit only names those things] → the prompt says that a unit is in a point only when it speaks about that thing or replies to it; `measure-points.ts` prints how many units are in two points or more; the user unchecks a point in step 4.
- [The model puts one thing in two points, or two things in one] → the user moves units and changes titles in step 4; `scripts/measure-points.ts` prints the points of a run so a prompt change can be read before it ships; numbers go in `experiment.md`.
- [The sub-question rule makes many small points and drops answers that fit no sub-question] → read the TVBS result during the prompt tuning; relax the rule in the prompt (an answer goes to the sub-question it is nearest to) if too many answer units are in no point.
- [Reasoning uses the whole output limit on another model] → the reasoning limit is sent; a cut answer is a failed analysis with a clear message, and continue runs the pass again.
- [Points and links disagree: a unit replies to a unit in another point] → by design; the row is a root in its point and the link kind still comes from the link.
- [Old runs show no points] → accepted (project principle); 「只重做回應分析」 makes them.

## Migration Plan

No data migration. The owner presses 「只重做回應分析」 on a run to get points (about US$0.07 for the TVBS run). Published bundles are made again by publishing.
