# Design

## Context

- This change is written against the specs as they are after `link-replies-with-haiku`, `rerun-reply-passes` and `remove-old-run-code`. Those three changes are in the working tree and not archived. Their deltas change `debate-explorer` (the line card shows the link kind) and `reply-chains` (the parents come from Haiku; the kinds 回答 / 追問 / 反駁 come from rules; the requirement about older analyses is removed). The deltas of this change copy the requirement text after those changes. Archive order: `link-replies-with-haiku`, `rerun-reply-passes`, `remove-old-run-code`, then this change.
- `app.svelte.ts` already has the corrections: `app.edits` (`repliesTo` per unit, `answered` / `nonReply` per `question:candidate` key), `setEdit` and `setJudgment` (they keep only values that differ from the model and save `PUT /api/runs/:id/overrides` after 500 ms), `parentOf` (`effParent`), `judgmentOf` (`effJudgment`), and `exchanges` (`exchangeView`: `isQ`, `linkKind`, computed from the effective values). The route checks that a parent is an earlier unit of another speaker; `'none'` is always valid.
- `ExplorePage` builds the chains with `buildChains(app.sentences, app.parentOf)`. So a correction changes the chains, the lines and the link kinds at once.
- Before this change, `ChainMode` showed a flat list of the chain units in time order, with verdict chips (only of the first unit) in category colours. `ExploreArticle` set the class `.chain` with no style.

## Goals / Non-Goals

**Goals:**
- See the structure of a chain (who answers whom) and the role of each unit.
- Remove a wrong link and undo the removal; change a verdict; see what the user changed.
- A verdict style that cannot be read as a category; a legend for 隱含.
- Find chains: a mark on the canvas and a list in the panel.

**Non-Goals:**
- No control to link a unit to another parent (only to no parent). The API accepts it, and a link changed through the API is shown as 已修改 with 復原.
- No control for the non-reply type or the follow-up kind. The line card still shows them.
- No change to the public site except the shared exchange table style.
- No change to the API, the saved files or the model passes.

## Decisions

### Tree from a pure helper
`chainTree(chain, byId, { isQuestion, linkKind, edited, judgmentKeys, judgmentOf })` in `src/lib/shared/explore.ts` walks the chain depth first from the root. Children are in time order (the order of `chain.ids`). Each row has `depth`, `parent`, `role`, `edited` and the verdicts placed on it. The role of the root is `question` (問) when `app.exchanges.isQ` says so, else `start` (發言). The role of any other unit is `linkKind(child, parent)`: 答, 追問 or 反駁.

*Assumption:* the brief says 「問 (root/question)」. A root that is not a question (for example an attack in a statement that a rival rebuts) is tagged 發言, because 問 would be wrong there.

### Where a verdict goes
A judgment `q:cand` goes on the first direct child of `q` said by `cand` (the start of that candidate's answer). When `cand` has no child under `q` (the judgment came from the reply window, not from a link), it goes on the row of `q`. Each verdict chip names the candidate. Only the first answer row of a candidate gets the chip, so a four-unit answer does not show the verdict four times. Every judged unit of the chain counts, not only the root (a follow-up question in turn 3 is also judged). `chainRows` now returns the verdicts of all units of the chain, with their keys, for the summary in the list and the card.

### 這不是回應 on the selected row only
All rows with a button 「這不是回應」 made the tree twice as tall in the first screenshots: each row needed a second line. The button shows only on the selected row (`focusId`: a click on the row in the panel, which also moves the canvas there, or a click on the unit on the canvas). So the user first looks at the unit in the transcript, then decides. A hint line under the legend says how to do it. With the keyboard: Enter on the row, Tab to the button, Enter. The root row never has the button: it has no parent.

*Alternative:* a small icon button on every row. Rejected: the panel is 400 px wide, and the text of the row would get too short; an icon is less clear than the words the owner asked for.

### Undo
`ExplorePage.unlink(id)` calls `app.setEdit(id, { repliesTo: 'none' })` and keeps `undo = { id, text }`. The unit leaves the chain at once (its replies, if any, make a new chain with it as root). Two ways back:
- A notice 「已把「…」移出回應鏈。」 with 「復原」 at the top of the panel body. It is sticky, so it stays visible when the panel is scrolled. Focus moves to its button, because the row that had focus is gone. It stays when the chain disappears (a chain of two units becomes one unit, so it is no chain, and the panel goes back to the list). 復原 puts the link back and selects the chain of the unit again. The notice goes away on a tab change, on a selection of another chain, or after 復原.
- Under the tree, 「你移出這條鏈的單位」 lists the units with `repliesTo: 'none'` whose model parent is in this chain (`unlinkedFrom`), each with 已修改 and 復原. This list comes from the saved corrections, so it is also there after a reload.

`restore(id)` calls `app.setEdit(id, { repliesTo: modelParent ?? 'none' })`. `trimEdit` drops a value equal to the model's, so the correction is removed, not set to the model's value.

### Verdict edit
The verdict chip is a native `<select>` inside a neutral chip, like the selects of the unit list: keyboard and screen reader support come free. The options are 有回答 / 隱含回答 / 沒有回答; when the value is changed, the model's option says 「（模型）」. The icon is outside the select (the option text has no icon, else the closed select shows it twice). A change calls `app.setJudgment(key, { answered })`. A saved `nonReply` correction stays in the file and shows again when the verdict goes back to 沒有回答 (`effJudgment` ignores it otherwise).

### Verdict style
New tokens in `app.css` for light and dark: `--verdict-bg` (neutral chip), `--verdict-yes`, `--verdict-part`, `--verdict-no` (icon colours: a muted blue, a grey violet, the ink colour; no red, teal or amber). Global classes `.vd-chip`, `.vd-ico[data-answered]` and `.edit-mark` (the 已修改 badge), used by `ChainMode`, the line card and `Exchanges`. `test/style-contrast.test.ts` checks ink on the chip at 4.5:1 and each icon at 3:1. Icons and labels are in `labels.ts` (`VERDICT_ICONS`, `IMPLICIT_NOTE`, `CHAIN_ROLE_LABELS`).

### Line card
The arrow between the two units says the link kind (「↓ 回答」) instead of 「↓ 回應」, and the hit path's aria label uses it too. The changed-link chip is the same 已修改 badge.

### Chain marks and list
`.u.chain::after` draws a 3 px accent tick 7 px left of the unit (between the text and the arrow heads of the lines at 14 px), only in the chains mode (the existing `inChain` prop). It takes no space, so the measured positions do not change. With no chain selected, the panel shows `#chain-list` (max height `min(42vh, 340px)`, scrolls): number, dot, time, first words, verdict icons with counts, size. A click calls `selectChain`, the same path as ‹ ›, so the canvas moves.

### Panel width on a phone
The panel was 400 px wide on a 390 px phone, so its right side (and the new buttons) was cut off. It is now `min(400px, 100% − 32px)`. The other modes only get narrower on a phone.

### Saving from the explore page
The page saves only these corrections. The back link calls `app.flushOverrides()` so a correction made less than 500 ms before is not lost.

## Risks / Trade-offs

- [A unit linked by the user (through the API) to a parent that the model did not give, then removed] → 復原 brings back the model's link, not the earlier user link. There is no page control that makes such a link, so this is accepted.
- [Deep trees] → The indentation stops at 4 levels (64 px), and deeper rows keep that indentation; the guide line shows the level.
- [Scroll in a scroll] → The chain list scrolls inside the panel body, which also scrolls. The list is short enough on desktop that the exchange table stays reachable.
- [A wrong role tag after a correction] → The role is computed from the effective links at read time, so it follows each correction at once.
