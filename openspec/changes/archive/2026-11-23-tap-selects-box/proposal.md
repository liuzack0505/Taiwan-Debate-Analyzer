## Why

The graph of a discussion point shows which words a unit replies to while the mouse pointer is on a box or a line. A finger cannot stay on a box: on a phone or a tablet the marks go away when the finger lifts, and 「回應的是」 never shows.

## What Changes

- On a touch screen (touch or pen), a tap on the body of a box or on a reply line selects it. The selection stays: the replied-to words are marked, the other boxes fade, and 「回應的是」 shows.
- A tap on another box or line moves the selection. A tap on the same box or line, a tap on empty space, Escape or a change of point ends it.
- The buttons in a box (the time, 「全文」, the transcript button, 「回頭提」) do their own action and do not select.
- In the explore page on a phone, 「回應的是」 replaces the list of points in the bottom sheet and can scroll. A folded sheet does not open by itself.
- The mouse keeps hover only. Step 4 in a window narrower than 760 px keeps its list (the marks in the graph show).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `discussion-points`: a tap selects a box or a line of the graph on a touch screen; the list column changes for a touch too.
- `debate-explorer`: the panel shows 「回應的是」 for a tapped box or line, also in the phone sheet.

## Impact

- `src/lib/components/TrackGraph.svelte` (the selection), `RepliedUnits.svelte` (no line limit when the column scrolls), `explore/ChainMode.svelte`, `explore/ExplorePage.svelte`.
- Tests: `test/components/points-tab.test.ts`, `test/components/explore-chain-review.test.ts`, `e2e/explore.spec.ts`.
