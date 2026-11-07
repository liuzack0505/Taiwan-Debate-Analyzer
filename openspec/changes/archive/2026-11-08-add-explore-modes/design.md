# Design

## Context

`ExplorePage.svelte` puts these items into the world of the canvas:
- `.ex-top`, which holds `Stats` and `Exchanges`.
- `.ex-body`, which holds `ExploreArticle` and `ExploreConclusion`.

The page draws the lines in an SVG layer, in world coordinates. The lines are chain edges (`child>parent`) and idea edges (`idea>id`). The idea edges start at the measured position of the idea card. A floating `#idea-bar` steps through the source units, and `ChainPanel.svelte` is the floating card for one chain.

`Stats.svelte` contains both the composition cards and the 「攻擊誰」 matrix, and the matrix opens `AttackDetails`. `attackPairs()` in `shared/attacks.ts` gives the attacks of each cell and their replies.

## Goals / Non-Goals

**Goals:**
- Only the article is in the world of the canvas.
- One floating panel holds the four modes and only one mode at a time.
- Each mode has only one highlight model, and the line layer, the mini-map and the focus use that model.
- The results step does not change.

**Non-Goals:**
- The mode is not kept in the URL or between visits. The page always opens in 發言組成.
- A click on a category in 發言組成 does not highlight units. This can be added later.
- There is no section filter on the attack matrix in the explore page. The matrix counts all units.
- No change to the public read-only site.

## Decisions

### One panel with tabs
`ChainPanel.svelte` becomes `ExplorePanel.svelte`. It keeps the floating shell, the fold button and the bound `open` prop, and adds a `mode` prop. The header holds the tabs and the controls of the mode. Each mode body is a small component:
- `ChainMode` holds the current chain body, and the `Exchanges` table when no chain is selected.
- `ConclusionMode` holds the candidate switch, the direction switch, the ideas and the source list of the selected idea.
- `Composition` itself (no wrapper was needed).
- `AttackMode` holds the matrix and the list of attacks of a cell.

A wider panel (about 400px) gives the matrix and the composition cards enough space. The panel body scrolls when its content is taller than the window.

*Alternative:* four separate floating cards. This was rejected because they would cover the canvas and the user asked for one switchable list.

### One switch row
`Switcher.svelte` is one row: 「‹ title ›」. The buttons are at the two edges and the title is in the middle, so every row of the panel that the user steps through has the same form and alignment. All the steps go around in a loop. The chain loop also includes the exchange table. The back and cancel buttons are in the body, so the title stays in the middle. While the panel is folded, Escape still goes back.

### Split `Stats`
`Stats.svelte` is split into two parts:
- `Composition.svelte`: the section filter and the cards.
- `AttackMatrix.svelte`: the table only. It has an `onCell(a, t)` callback and a `selected` cell.

`Stats` uses both parts and keeps its `AttackDetails` beside the matrix, so that the results step and the public site keep the same DOM IDs and the same behavior. The explore page uses the parts with its own list of attacks.

### One selection model
The page has one `selected` value:
- `{ kind: 'chain', id }`
- `{ kind: 'idea', key }`
- `{ kind: 'attack', a, t, i }`

A change of mode clears it. Derived values are calculated from it:
- `lit`: the set of highlighted units.
- `edges`: the list of `[child, parent]` pairs.
- The mini-map marks.

The edges are as follows:
- For a chain: the reply links of the chain, as now.
- For an attack: each defense reply to its attack, so the hover card shows 回應攻擊 through `edgeDetail`.
- For an idea: no edges. The idea-edge code and the idea measurement are removed.

The `stepIdea` / `ideaReturn` logic moves from the bar into the conclusion mode, with no change:
- The view is saved when the user selects the first idea.
- The saved view is restored on cancel.

### Unit clicks per mode
A click on a unit selects its chain only in the 回應鏈 mode. In the other modes, a click on a highlighted unit focuses it, and a click on another unit does nothing. A click on a unit does not switch the mode silently.

### Canvas layout
The world holds only the article, at the old padding and without the left margin and the conclusion column. `fitView` fits the bounds of the article. The panel cover (`leftCover`) stays, so that centering puts a unit to the right of the panel.

## Risks / Trade-offs

- [The matrix for 4 or more candidates is wide for a 400px panel] → The table scrolls horizontally in its box, as it does on a narrow results page.
- [The user cannot see the conclusion and an idea's units at the same time when the units are far apart] → The panel stays visible and lists the source units with their times, and the mini-map marks them.
- [Splitting `Stats` could change the results step] → The current results and summary e2e tests and the component tests of `Stats` must pass without changes.
