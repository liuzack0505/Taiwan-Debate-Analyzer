# Proposal

## Why

The 討論點 tab is up to 1,800 px wide, and the other two tabs of step 4 are 1,120 px: the page changes its frame when the user changes the tab. The strip 「回應的是」 floats over the graph, shows only two lines of the replied-to words, shows only when the replied-to box is out of the window, and stays for about one second after the pointer leaves. The owner wants one frame for the three tabs, and wants to read the replied-to words in the column of the point list, which has more room and does not cover the graph.

## What Changes

- Every page has one frame: 1,200 px wide with a padding of 16 px (it was 40 px), so 1,168 px of content. The header, each page of the app and the public site use it. The three tabs of step 4 (統計, 單位, 討論點) have the width of the frame; the 討論點 tab is no longer wider than the others. (The first version of this change moved only the step 4 tabs 24 px outside the frame; the owner then asked for the same frame on the whole site.)
- In the 討論點 tab, the column of the point list is 300 px wide, the gap between the column and the graph card is 16 px, and the padding of the graph card is 16 px.
- When the mouse pointer is on a box or a line of the graph, or the keyboard focus is on a line, the column shows 「回應的是」 and the replied-to units in the place of the point list. The list comes back in the same frame that the pointer leaves, at the same scroll position. The column has a fixed height (the window minus the header) in the two states, so it does not change height.
- A replied-to unit in the column shows the speaker, the time, and the marked sentences with one sentence before and one after; 「…」 shows where text is cut. A reply with no marked sentence shows the full text of the unit.
- A hover on a box shows each unit that the box replies to. A hover on a line shows only the unit of that line. When the height is not sufficient, a unit is cut at its end with 「…」, and a short unit gives its unused height to a long one. The column has no scroll bar in this state.
- **BREAKING** The strip 「回應的是」 at the top of the graph is removed, with its one-second hold and its button that scrolls to the replied-to box.
- A folded box no longer changes its text to start at the first marked sentence. The marks in the replied-to box and the pale boxes stay.
- Not changed: windows narrower than 760 px (the list is above the graph), touch, the 「全文」 button, the 「回頭提」 button, the explore page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `discussion-points`: the list column shows the replied-to units during a hover; the strip is removed; a folded box does not jump; the sizes of the tab.
- `app-shell`: every page has the same frame.

## Impact

- `src/lib/components/PointsTab.svelte` (the column, the sizes), `src/lib/components/TrackGraph.svelte` (the strip removed, the hover given to the tab, no jump in a folded box), `src/lib/shared/explore.ts` (two pure helpers: the text near the marks, the division of the height), `src/lib/styles/app.css` (the page frame).
- Tests: `test/explore.test.ts`, `test/components/points-tab.test.ts`, `test/components/results-tabs.test.ts`, `e2e/explore.spec.ts`.
- `README.md`, `README.en.md`, `AGENT.md`.
- No change to saved data or to the analysis. The public site gets the same frame.
