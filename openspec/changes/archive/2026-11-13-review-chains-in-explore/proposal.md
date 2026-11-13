# Proposal

## Why

A UI review of the 回應鏈 mode of the explore page found four problems:

1. The user cannot see or fix a wrong reply link or a wrong answer verdict. The API and the saved corrections (`repliesTo`, the judgments) exist, but no page control uses them.
2. The panel lists the units of a chain as a flat list in time order, with no role. With six units, the user cannot tell which unit answers which.
3. The verdict chips use the category colours (沒有回答 is attack red, 有回答 is acclaim teal, 隱含 is defense amber). So 「沒有回答」 looks like an attack. The line card shows a generic 「↓ 回應」 next to a verdict, and the user does not know what 隱含 means.
4. The units that belong to a chain have no mark on the canvas (the class `.chain` has no style), and the only way to find a chain is to step with ‹ › through all of them.

## What Changes

- The 回應鏈 mode shows the selected chain as a tree: each unit is indented under the unit it replies to. A role tag is in front of each row: 問 (a question that starts the chain) or 發言 (another first unit), and 答, 追問 or 反駁 from the link kind.
- The answer verdict of a question for a candidate is shown on the first row of that candidate under the question. It is a select: 有回答, 隱含回答, 沒有回答. A change is saved as a judgment correction.
- A row that the user selects (a click in the panel or on the canvas) shows the button 「這不是回應」. It saves `repliesTo: 'none'` for that unit, and the unit leaves the chain. A notice with 「復原」 shows at the top of the panel, and the units that the user removed are listed under the chain with 「復原」.
- A changed link or verdict has a small 「已修改」 badge. In the verdict menu, the model's value is marked 「（模型）」.
- Verdicts get their own style: a neutral chip with the icons ✓ ◐ ✕, colour tokens in `app.css` for light and dark, a one-line legend with 「隱含：沒有直接說，但從內容可推出答案」. The line card and the exchange table (results step, public page, explore panel) use the same style. The line card shows the link kind (回答, 追問, 反駁) instead of 「回應」.
- In the 回應鏈 mode, the units of a chain have a thin mark at their left on the canvas. When no chain is selected, the panel shows a scrollable list of all chains (number, first words, verdict summary, size); a click selects the chain.
- The explore page now saves the user's link and verdict corrections. It saves nothing else.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `debate-explorer`: the explore page saves link and verdict corrections; the chain panel has the chain list, the tree with role tags, the verdict menu, 這不是回應 and 復原; chain units are marked on the canvas; the line card uses the link kind and the verdict style.
- `reply-chains`: the explore page is the page that lets the user remove a link and undo it.
- `reply-classification`: the user changes an answer verdict on the explore page; verdicts have a neutral style with icons and a legend.

These deltas are written against the requirements as they are after the changes `link-replies-with-haiku`, `rerun-reply-passes` and `remove-old-run-code` (not archived yet, already in the code). Archive those three changes first, in that order.

## Impact

- Code: `src/lib/shared/explore.ts` (`chainRows` verdicts of all units of the chain, `chainTree`, `unlinkedFrom`), `src/lib/shared/labels.ts` (`CHAIN_ROLE_LABELS`, `VERDICT_ICONS`, `IMPLICIT_NOTE`), `src/lib/styles/app.css` (verdict tokens and classes), `ChainMode.svelte`, `ExplorePage.svelte`, `ExploreArticle.svelte`, `ExplorePanel.svelte` (width on a phone), `Exchanges.svelte`.
- API and data: no change. The page uses `PUT /api/runs/:id/overrides` with `edits` (`repliesTo`, `answered`), as the unit list already does.
- External: none. No model request.
- Tests: unit tests for the helpers; component tests for the tree, 這不是回應, 復原, the verdict edit, the legend and the chain list; an e2e test that marks a link wrong with the fake services; updated explore and exchange tests; the contrast test checks the verdict tokens.
- Docs: AGENT.md, README.md, README.en.md.
