# Tasks

## 1. Check the problems

- [x] 1.1 Look at the screenshots that were made before the change (`scratchpad/shots/`: `an-list-phone.png`, `an-exchanges-phone.png`, `run-speakers-desk-light.png`, `run-summary-desk-light.png`, `run-analysis-desk-dark.png`, `settings-phone-dark.png`, `home-desk-light.png`, `run-speakers-phone-view.png`, `run-units-desk-light.png`) and read `SentenceList`, `SectionBand`, `PublishControl`, `SettingsPage`, `HowSteps`, `StepBanner`, `UnitsStep` and `app.css`. Verify: each of the nine problems shows, with the numbers in design.md (the table `min-width: 860px`, `#b58aa6` against `#b8829a`, `repeat(3, …)`, `btn primary` on publish, an always sticky save bar, a card with a shadow and no handler, one banner row per step below 900 px, every unit rendered, 17 font sizes).

## 2. Tokens

- [x] 2.1 Add the type scale (`--fs-2xs` … `--fs-hero`), `--accent-text`, and the grey section tokens `--sec-statement` and `--sec-ink` (light and dark) to `app.css`, and remove `--sec-question` and `--sec-cross`. Change every rule of `app.css` and `SettingsPage.svelte` with a size of the scale to the token, and change the off-scale sizes in the rules of this change. Verify: `grep` finds no `--sec-question` or `--sec-cross`, `SettingsPage.svelte` has no pixel font size, and the only pixel sizes left in `app.css` are the ones listed as follow-up in design.md.
- [x] 2.2 Extend `test/style-contrast.test.ts`: `--accent-text` on the surface and the paper (4.5:1), `--sec-ink` on the surface and on `--sec-statement` (3:1), a test that the section tokens are grey and the candidate colours are not, and a test that no `.how` rule has a shadow, a pointer cursor, a transform or a hover rule. Verify: the test file passes in light and dark mode.

## 3. Tables on a phone

- [x] 3.1 In `SentenceList.svelte`, give each cell a class and `data-label` with its column name. In `app.css`, below 600 px, show each row as a card (time, speaker and category on the first line, the text with the full width, then the detail, the speech act and the confidence with their names). Verify: a component test checks the labels and the classes of the cells, and an e2e test at 390 × 844 finds the category inside the window on the line of the time, the text wider than 280 px, the selects visible, no header row and no sideways page scroll.
- [x] 3.2 Make names `nowrap` (`.who`), keep the count of a non-reply type with its last word in `Exchanges`, use `keep-all` on the table headers, and make the matrix and the exchange table fit at 390 px. Verify: the existing exchange tests pass unchanged, and a measure of the TVBS run at 390 px gives `scrollWidth` = `clientWidth` (358) for the exchange table and the matrix.

## 4. Section marks

- [x] 4.1 Restyle the band marks in `app.css` (light grey, hatched, dark grey, outline) and add the legend `#sections-legend` to `SectionBand.svelte` with the same classes. Verify: a component test checks the four legend items, their names and their classes, and the screenshots of the speaker step (light and dark) show grey marks and the legend.

## 5. Grids and buttons

- [x] 5.1 Change `.comp` and `.summary-cands` to `auto-fit` with `minmax(min(100%, 320px), 1fr)` and remove the one-column rule at 900 px. Verify: the screenshots at 1440 px show two cards that fill the row in 發言組成 and 政見摘要, and the e2e test finds the three sample cards on one row at 1280 px.
- [x] 5.2 Add `.btn.outline` and use it for 「發佈到公開網站」 / 「重新發佈」 in `PublishControl.svelte`. Verify: the publish component test checks `outline` and no `primary`, and the e2e test finds `#publish` with `outline` and `#to-summary` with `primary`.

## 6. Settings, home and banner

- [x] 6.1 In `SettingsPage.svelte`, make the save bar float only when there are unsaved changes or an error (`floating`, `data-floating`), a plain row at the end of the page otherwise, and one line on a phone (`.save-names` hidden there). Verify: the existing settings tests pass unchanged, a new component test checks the float state before, during and after a change, and a new e2e test at 390 × 844 finds the bar below the first screen with no change, then inside the window and less than 72 px high with a change, with 「儲存設定」 reachable by focus.
- [x] 6.2 Make the home step list flat in `HowSteps.svelte` and `app.css`: number, name and one line, no card, shadow, pointer or hover. Verify: the home component test finds five names, five lines and no link, button or `tabindex` in the list, and the style test passes.
- [x] 6.3 Below 760 px, make the step banner one row in `app.css` (circles, the name only on the open step). Verify: the e2e test at 390 × 844 finds the banner less than 70 px high and inside the window, the open label visible, the other labels hidden and the `aria-label` with the name; the existing banner tests pass unchanged.

## 7. Unit step

- [x] 7.1 In `UnitsStep.svelte`, fold each foldable turn to its first unit (`.folded`, one line), add the fold button in the header (`data-fold`, `aria-expanded`, `aria-controls`, 「展開 N 個單位」 / 「展開全文」 / 「收起」) and 「全部展開」 / 「全部收起」 (`#units-toggle-all`). Verify: a component test opens one turn, opens and folds all, and checks the names and `aria-expanded`; the read-only checks (component and e2e) exclude only `[data-fold]`; the e2e test opens one turn with the mouse and one with the keyboard, and the list is taller after 「全部展開」.

## 8. Docs and final checks

- [x] 8.1 Update the rows of AGENT.md for `app.css`, `SettingsPage`, `StepBanner`, `UnitsStep`, `SectionBand` and `HowSteps`. Verify: each row says what the code does after the change.
- [x] 8.2 Take the screenshots after the change at 1440 × 900 and 390 × 844, light and dark, of the home page, the speaker step, the unit step, the results (top, composition, matrix, exchanges, unit list), the policy summary and the settings page (no change, a change, the end of the page), with a scratch `DATA_DIR` in mock mode and every non-GET API request blocked. Verify: we looked at each screenshot, and the page `scrollWidth` is the window width on every page.
- [x] 8.3 Run `npm run check`, `npm test` and `npm run test:e2e`, and `openspec validate polish-layout --strict`. Verify: 0 errors, all tests pass, and the change is valid.
