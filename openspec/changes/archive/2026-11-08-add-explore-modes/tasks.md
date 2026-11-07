# Tasks

## 1. Split the statistics

- [x] 1.1 Split `Stats.svelte` into `Composition.svelte` (section filter and cards) and `AttackMatrix.svelte` (the table, with `onCell` and `selected`). `Stats` must use both parts and keep `AttackDetails`. Verify: the current `Stats` component tests and the results e2e tests pass without changes.

## 2. The panel and its modes

- [x] 2.1 Change `ChainPanel.svelte` into `ExplorePanel.svelte`, with the tabs 發言組成 / 回應鏈 / 攻擊 / 結論 and a bindable `mode` that starts at 發言組成. The fold button keeps the tabs, and in 回應鏈 mode it also keeps the chain counter and the previous and next buttons. Verify: a component test switches the tabs and folds the panel.
- [x] 2.2 Add `ChainMode`: the current chain body, and the `Exchanges` table while no chain is selected. The previous and next buttons go around a loop that includes the table (table → first chain → … → last chain → table). Verify: a component test shows the table without a selection, and the chain with its units after a selection.
- [x] 2.3 Add `ConclusionMode`:
  - candidate and direction switches;
  - the ideas with the number of their source units;
  - the view of the selected idea, with the source list, the previous and next buttons and cancel;
  - the note 「還沒有產生結論」.

  Verify: a component test switches the candidate and the direction, selects an idea and cancels.
- [x] 2.4 Show `Composition` as the 發言組成 mode (no wrapper component was needed). Verify: a component test checks the section filter.
- [x] 2.5 Add `AttackMode`:
  - the `AttackMatrix`, and a click on a cell opens the list;
  - the list shows one attack with its replies, the 「i / n」 header, the previous and next buttons and the back button;
  - the list says that no reply was found when there is no reply.

  Verify: a component test opens a cell, goes to the next attack and goes back.

## 3. The page

- [x] 3.1 In `ExplorePage.svelte`:
  - remove `.ex-top`, the conclusion column, the idea measurement and edges, and `#idea-bar`;
  - keep only the article in the world;
  - fit and center on the article.

  Verify: in e2e, 全部顯示 shows the whole article, and `#ex-conclusion` / `.ex-top` are not on the canvas.
- [x] 3.2 Change the selection to one model for chain, idea and attack:
  - a change of mode clears it, and Escape and a click on empty canvas clear it;
  - `lit`, the edges (attack replies → attack) and the mini-map marks come from it;
  - a click on a unit selects its chain only in 回應鏈.

  Verify: in e2e, a mode switch clears the lines, and the hover on an attack line shows 回應攻擊.
- [x] 3.3 Connect the movement for each mode:
  - previous and next for chains, ideas and attacks move the canvas to the unit;
  - a click on a unit in a list moves the canvas to the unit and focuses it;
  - idea cancel returns to the view that was saved.

  Verify: e2e steps through a cell and an idea, and cancel restores the exact transform.

## 3b. Switch rows

- [x] 3b.1 Add `Switcher.svelte`, one 「‹ title ›」 row with the buttons at the two edges and the title in the middle. Use it for the chains, the attacks of a cell, the source units of an idea, the candidate and the direction of the conclusion, and the section of the composition (the `filter={false}` prop of `Composition` hides its filter buttons). All of these rows go around in a loop. The back and cancel buttons move into the panel body. Verify: the component tests step around the candidate, direction, attack and idea loops, and a check on the real run steps around the section loop.

## 4. Tests and docs

- [x] 4.1 Update `test/components/explore.test.ts` for the panel and the modes, and update `e2e/explore.spec.ts` for the four modes. Verify: `npx vitest run`, `npx playwright test` and `npx svelte-check` (after `npx svelte-kit sync`) pass.
- [x] 4.2 Do a check on the real run 46c98b66, read-only (`MOCK=1`, scratch `SETTINGS_ENV_FILE`): each mode, a screenshot of each mode, and the zoom of 全部顯示. Verify: the screenshots are saved in the scratchpad.
- [x] 4.3 Update README.md, README.en.md and AGENT.md for the modes, the canvas that has only the article, and the new components. Verify: the docs name the four modes.

## Workflow follow-up

- `/opsx:archive`, then commit and push when the user asks.
