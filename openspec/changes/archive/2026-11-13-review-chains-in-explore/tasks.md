# Tasks

## 1. Helpers and style

- [x] 1.1 In `src/lib/shared/explore.ts`, make `chainRows` return the verdicts of every judged unit of the chain (`{ key, question, cand, answered }`), and add `chainTree` and `unlinkedFrom`. Verify: unit tests in `test/explore.test.ts` for the tree order and depth, the roles (問 / 發言 / 答 / 追問 / 反駁), a verdict on the first answer row of the candidate and on the question when there is no answer row, the edited flag, and a unit cut from a chain.
- [x] 1.2 In `src/lib/shared/labels.ts`, add `CHAIN_ROLE_LABELS`, `VERDICT_ICONS` and `IMPLICIT_NOTE`. Verify: `npm run check` has 0 errors.
- [x] 1.3 In `src/lib/styles/app.css`, add the verdict tokens (light and dark) and the classes `.vd-chip`, `.vd-ico`, `.edit-mark`; add the pairs to `test/style-contrast.test.ts`. Verify: the contrast test passes for light and dark.

## 2. Chain panel

- [x] 2.1 Rewrite `ChainMode.svelte`: the chain list with jump when no chain is selected, the tree with indentation and role tags, the verdict summary, the legend, the verdict select with 「（模型）」 and 已修改, 「這不是回應」 on the focused row, 已修改 + 復原 for a changed link, the list of removed units, the sticky undo notice that takes the focus. Read-only without the callbacks. Verify: component tests in `test/components/explore.test.ts` (list, tree tags, read-only) pass.
- [x] 2.2 In `ExplorePage.svelte`, build the tree and the removed units, wire `unlink` / `restore` / undo (`app.setEdit`), the verdict edit (`app.setJudgment`), clear the undo on a tab change and on another chain, flush the save on the back link. Verify: `test/components/explore-chain-review.test.ts` (the tree and tags, 這不是回應 saves `repliesTo: 'none'` and the unit leaves the chain, 復原 from the list and from the notice also when the chain is gone, a link changed elsewhere with 復原, the verdict edit saved and marked, back to the model removes it, the legend, the chain list jump, the canvas marks only in the chains mode) passes.
- [x] 2.3 Line card: the verdict as `.vd-chip` with its icon, 已修改 for a changed link, the arrow and the aria label with the link kind instead of 回應. Verify: e2e `explore.spec.ts` checks 「↓ 反駁」 on the arrow.

## 3. Canvas, exchange table, panel width

- [x] 3.1 In `ExploreArticle.svelte`, style `.u.chain` with a tick that takes no space. Verify: the component test finds `.u.chain` only in the chains mode; the after screenshots show the tick left of the chain units and clear of the line arrows.
- [x] 3.2 In `Exchanges.svelte`, show the verdict icons in the counts and the 隱含 line below the table. Verify: `test/components/exchanges.test.ts` checks the icons and `#exchanges-legend`.
- [x] 3.3 In `ExplorePanel.svelte`, make the panel at most the window width minus 32 px. Verify: the phone screenshots show the whole panel with the 「這不是回應」 button.

## 4. Tests and check

- [x] 4.1 Add an e2e test in `e2e/explore.spec.ts`: on an analyzed sample run with the fake services, the chain list jump, the tree tags, 這不是回應 saves the correction (read back with `GET /api/runs/:id`), the unit leaves the chain, reload shows it in the removed list, 復原 removes the correction, the keyboard path (Enter, Tab, Enter; the focus moves to 復原), and a correction just before the back link is saved. Verify: `npx playwright test e2e/explore.spec.ts` passes.
- [x] 4.2 Run `npm run check`, `npm test` and `npm run test:e2e`. Verify: 0 errors and all tests pass; tests use only scratch data, never the real `data/`, `examples/` or `.env`, and no paid API is called.
- [x] 4.3 Take after screenshots of the chains mode (desktop light and dark, phone light and dark: the list, a chain tree, a focused row, after a removal, a line card) with the built app in mock mode on a scratch copy of a run (only `/overrides` PUTs allowed, every change undone), look at them and fix what is wrong. Verify: the files are in the scratchpad `shots-after/`.

## 5. Docs

- [x] 5.1 Update AGENT.md (explore helpers, `ChainMode`, `ExploreArticle`, the line card, `Exchanges`, the panel width, `app.css`, the corrections line), README.md and README.en.md. Verify: the rows name the new helpers, ids and the verdict tokens.

## Workflow follow-up

- Archive `link-replies-with-haiku`, `rerun-reply-passes` and `remove-old-run-code` first, then `/opsx:archive` this change, then commit when the user asks.
