# Proposal

## Why

The explore canvas now holds the transcript, the statistics, the exchange table and the conclusion cards. Together they make a very large canvas: 全部顯示 zooms out to about 2% on a long debate, and the lines from a conclusion idea to late units are very long. The canvas should hold only the transcript. The other information belongs in the floating card, one view at a time, so that the user can pick what to explore and see it next to the text it points to.

## What Changes

- The floating card at the top left becomes a panel with four modes that the user switches with tabs in its header, in this order: 發言組成, 回應鏈, 攻擊 and 結論. The page always opens on 發言組成.
- **回應鏈 mode** works as the chain card does now: one chain at a time, previous and next, its units and its lines. The exchange table (questions answered, answered implicitly, not answered) moves here from the canvas and shows while no chain is selected.
- **結論 mode** shows the conclusion in the panel. Switches select the candidate and the direction (政見方向). The panel shows the ideas of that direction. Clicking an idea highlights its source units on the canvas. The panel then lists those units, with previous and next buttons and a cancel button. Cancel goes back to the idea list and moves the canvas back to where it was when the idea was clicked. The floating idea bar over the canvas is removed.
- **發言組成 mode** shows the category statistics of each candidate, with the section filter, in the panel.
- **攻擊 mode** shows the 「攻擊誰」 table. Clicking a cell changes the panel to a list of the attacks of that pair, one at a time, with previous and next buttons and a back button to the table. Each attack is highlighted on the canvas with its defense replies, and lines join the replies to the attack.
- **BREAKING (UI):** the canvas shows only the transcript. The statistics, the exchange table and the conclusion cards are no longer on the canvas, and no lines go from a conclusion idea to its units. 全部顯示 fits the article only.
- The mini-map marks the highlighted units of whichever mode is active.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `debate-explorer`:
  - The canvas holds only the transcript.
  - The floating chain card becomes a panel with four modes.
  - The conclusion is selected in the panel, without lines on the canvas.
  - New requirements are added for the 發言組成 mode and for the 攻擊 mode with its list of attacks.

## Impact

- `src/lib/components/explore/`:
  - `ExplorePage.svelte` loses the canvas statistics, the conclusion column and the idea bar, and gains a mode and an attack selection.
  - `ChainPanel.svelte` becomes the mode panel, with one part for each mode.
  - `ExploreConclusion.svelte` is changed for the panel.
- `Stats.svelte` is split so that the composition cards and the attack matrix can be shown separately. The results step looks the same as before.
- No new API, no change to saved files and no new dependency.
- Tests: the explore component tests and `e2e/explore.spec.ts` change. README, README.en and AGENT describe the modes.
