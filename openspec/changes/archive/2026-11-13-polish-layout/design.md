# Design

## Context

- This change is written against the specs as they will be after the five changes that are in the working tree and not archived. Archive order: `link-replies-with-haiku`, `rerun-reply-passes`, `remove-old-run-code`, `review-chains-in-explore`, `fit-explore-to-phone`, then this change. The deltas of this change only ADD requirements to `app-shell`, `debate-sections` and `discourse-units`, so they do not touch the requirements that those changes modify (in `app-shell`: "The style is low contrast and stays readable" by `fit-explore-to-phone`, "The unit list shows and edits the details and the speech act of a unit" by `remove-old-run-code`, and the two added requirements of `rerun-reply-passes`). The one MODIFIED requirement, `app-settings` "A settings page shows the three groups of settings", is not changed by any of the five changes (`link-replies-with-haiku` changes three other `app-settings` requirements).
- The explore page belongs to `review-chains-in-explore` and `fit-explore-to-phone`. This change does not touch its components. The explore panel shows the shared `Exchanges` table, so it gets the same table fix.
- We checked each problem of the review before the change, on the screenshots in `scratchpad/shots/` (1440 × 900 and 390 × 844, light and dark) and in the code:
  1. `an-list-phone.png`: the text column of the unit list is about four characters wide and 類別 is cut off. The table has `min-width: 860px` in a sideways scroll box. In `an-exchanges-phone.png`, 「沈伯 / 洋」 and 「隱含 / 0」 break.
  2. `--sec-cross` `#b58aa6` against candidate 2 `#b8829a` (`PALETTE` in `util.ts`), and `--sec-question` `#7f9cc0` against the accent `#4f719c`. `run-speakers-desk-light.png`: the band has no legend.
  3. `.comp` and `.summary-cands` have `repeat(3, minmax(0, 1fr))`. `run-summary-desk-light.png` shows two cards and an empty third column.
  4. `PublishControl` uses `btn primary`. `run-analysis-desk-dark.png` shows two filled buttons.
  5. `.save-bar` is `position: sticky` always. `settings-phone-dark.png`: the bar covers about 140 px in the middle of the page with 「沒有還沒儲存的變更」.
  6. `.how li` has a surface card and a shadow like the run tiles, but `HowSteps` has no link or handler.
  7. Below 900 px, `.banner` is one row per step (5 × 48 px plus padding, about 300 px).
  8. `UnitsStep` shows every unit of every turn: about 28,600 px for the TVBS debate (92 turns, 361 units).
  9. 17 different `font-size` values from 11 px to 60 px in `src/`.

## Goals / Non-Goals

**Goals:**
- The results, the speaker step, the unit step and the settings page can be read on a 390 px phone with no sideways scroll.
- Section kinds and candidates cannot be confused.
- One filled button per step card.
- No element looks like a control when it is not one.
- A small type scale that new code uses.

**Non-Goals:**
- No change to the server, the API, the saved files or the explore page.
- No new data or controls except the fold buttons of the unit step.
- We do not change every component to the type scale (see the follow-up below).

## Decisions

### Unit list cards are CSS only
Below 600 px a media query makes the table rows flex boxes: `display: block` for the table body, `display: flex; flex-wrap: wrap` for each row, `order` to put time, speaker and category on the first line, the text at `flex-basis: 100%`, and the other three cells after it. Each cell has `data-label` with its column name, and `::before { content: attr(data-label) }` shows it for the detail, the speech act and the confidence. The header row is hidden. We kept one table for both layouts, because the selects, the filters and the e2e selectors (`tr[data-sentence]`, `select.fn-select`, …) stay the same. Two markups (a table and a card list) would need two sets of handlers. The breakpoint is 600 px from the review. A container query was not used: the list is always as wide as the page.

### Names and counts
`.who` (the name in `Badge`) gets `white-space: nowrap`, so no name breaks in any table, matrix or card. The count of a non-reply type in `Exchanges` is in a `nowrap` span that starts with the space, so 「論點 16」 can move to the next line only together. The answer counts were already `nowrap` (`.ex-v`). The header of the corner cell of the matrix and the column headers of the exchange table use `word-break: keep-all`. On a phone the cells of the matrix and the exchange table have less padding, and the exchange table uses `--fs-m`. We measured both tables at 358 px (the 390 px window minus the margins) with the TVBS data: they fit.

### Section marks: greys and a pattern
The tokens `--sec-question` and `--sec-cross` are removed. Two grey tokens stay: `--sec-statement` (light grey, `#d2d4d9` / `#474b54`) and `--sec-ink` (dark grey, `#6b6f78` / `#b2b6be`). 申論 is the light grey, 提問 is diagonal lines of `--sec-ink` on the light grey, 交叉詰問 is solid `--sec-ink`, and an unclassified turn is a 1 px outline. Candidate colours always have a hue (`PALETTE`), so a grey cannot be read as a candidate. The legend uses the same `.sb-seg k-…` classes as the band, so it always matches. The contrast test checks `--sec-ink` on the surface and on the light grey (3:1, graphics) and checks that both tokens are grey (the difference of the RGB channels is at most 16) and that every candidate colour is not.

### Grids
`repeat(auto-fit, minmax(min(100%, 320px), 1fr))`. Two candidates fill the row. Three fit in 1120 px (the page width). A fourth candidate goes to a new row. The `min(100%, …)` keeps the grid inside a narrow window, so the old 900 px rule for one column is removed.

### Publish is an outline button
New class `.btn.outline`: transparent, a 1.5 px inset ring and text in the new token `--accent-text` (`#4a6b95` light, `#8fb0d6` dark, checked at 4.5:1 on the surface and the paper). `--accent` on the dark surface is only about 3.2:1, so it could not be used for text. The confirmation 「發佈」 inside the question stays filled, because it is the only action of that question.

### Settings save bar: float only when there is something to save
`floating = changed.length > 0 || error`. Without it, the bar is in the normal flow at the end of the page, with a top line, and takes no space on the screen. With it, it is the sticky floating bar as before. On a phone the floating bar is one line: the names of the changes are hidden there (`.save-names`), the count stays, and the buttons are smaller. The buttons are always in the page, so keyboard access and the save behaviour do not change. We preferred this to a bar that only becomes smaller, because the review asked for no space when nothing changed. `data-floating` is on the bar for the tests.

### Home steps: not a control
We chose to remove the control look and not to make links. A step on the home page has nothing to open: there is no run yet, and the steps of a run are opened from the banner of that run. Links to empty steps would be dishonest. The list is now flat: a top line, the number, the name and one line of text, with `cursor: default` and no shadow or hover rule. A style test checks that no `.how` rule has a shadow, a pointer cursor, a transform or a hover or active selector.

### Phone banner
Below 760 px the banner is a flex row. A step that is not open shows only its circle (`.blabel` hidden). The open step grows and shows its name. The buttons keep their `aria-label` (number, name, state), so screen readers and the e2e tests (`[data-step=…]`) do not change. 760 px and not 640 px: at 700 px the five names do not fit in one row of the old grid. The banner is 52 px high at 390 px (before: about 300 px). There is no markup change, so `StepBanner.svelte` and its component test do not change.

### Unit step folds
State: a `SvelteSet` of the open turns, keyed by the first cue of the turn. All turns are folded when the step opens. A folded turn renders only its first unit, with `white-space: nowrap` and an ellipsis. A turn is foldable when it has more than one unit or its one unit is longer than 24 characters. A shorter unit takes one line on a desktop and at most two lines on a phone, so a button would save almost nothing. 「全部展開」 opens every foldable turn and then reads 「全部收起」. The fold buttons are the only buttons in `#units-list`. The "read only" checks (component and e2e) now exclude `[data-fold]`. The unit list became a grid with `minmax(0, 1fr)`, because a `nowrap` line made the grid wider than the page. The page is about 9,500 px high on a desktop for the TVBS debate (before: 28,600 px). A shorter page would need folding by section. We did not do that, because a turn is the unit of the split and of the redo.

### Type scale
Ten tokens: 12, 13, 14, 15, 17, 20, 24, 32, 44, 60 px. These are the sizes that were used most. 11 px, 16 px, 18 px, 19 px, 22 px, 30 px and 36 px are not in the scale. Every rule in `app.css` and in `SettingsPage.svelte` with a size of the scale now uses the token (98 rules in `app.css`, no visual change). The sizes not in the scale were changed in the rules of this change: the banner label (16 → 17), the composition name (22 → 24), the unit table (16 → 15), and in the settings page (16 → 15, 22 → 24, 30 → 32).

**Follow-up (not in this change):** these still use raw pixel sizes:
- `app.css`: `.btn.big` and `.home-form .btn` (18), `textarea` (16), `.runs-head h2` (36), `.tile-title` and `.vc-title` (18), `.cbadge`, `.badge`, `.turn-head strong`, `.sent` and `.summary-head .btn.primary` (16), `.hero h1` on a phone (36), `.psent` (18) and `.prow.current .psent` (22) of the public site, and `.edit-mark` (11).
- The scoped styles of the explore components (`src/lib/components/explore/*`), the public site components (`src/public/components/*`) and the other local components that this change does not touch.

## Risks / Trade-offs

- [A card row is harder to scan than a table row] → only below 600 px, where the table could not show the text at all.
- [Hiding the names of the changes on a phone] → the count stays, and the names are in the page (`.save-names` is hidden only in the floating bar on a phone).
- [The units fold hides content] → the first line and the unit count are always shown, and one press shows everything. Folding is not saved, so a reload folds again.
- [A grey legend is less lively] → the kinds are a secondary fact, and the candidates own the colours.
- [The public site shares `app.css`] → it gets the same grid and table changes. Its `PublicSummary` uses `.summary-cands`, so two candidates fill the row there too.

## Assumptions (the owner was not asked)

- 600 px for the card layout and 760 px for the one-row banner, from the review and our screenshots.
- The descriptions of the five home steps are new copy, in neutral words.
- 「展開全文」 for a turn with one long unit, and no button for a turn with one short unit (24 characters or less).
- The settings bar also floats while there is a save error, so the error stays on the screen.
