# Proposal

## Why

A UI review of the local app (not the explore page) found nine layout problems. We checked each of them on screenshots that were made before the change, at 1440 × 900 and 390 × 844, in light and dark mode.

1. **Tables collapse on a phone.** In the unit list of the results, the text column is about four characters wide, and the column 類別 is cut off at the right edge. In the other tables, names and counts break in the middle (「沈伯 / 洋」, 「隱含 / 0」).
2. **The section colours look like candidate colours.** 交叉詰問 (`#b58aa6`) is almost the colour of candidate 2 (`#b8829a`), and 提問 (`#7f9cc0`) is near the accent colour. The section band in the speaker step has no legend, so the user cannot tell which colour is which kind.
3. **Two candidates leave an empty third column** in 發言組成 and 政見摘要, because the grids always have three columns.
4. **「發佈到公開網站」 has the same style as 「下一步」.** The card has two primary buttons, so the main action of the step does not stand out.
5. **The save bar of the settings page takes about 140 px on a phone**, also when nothing is changed.
6. **The five step cards on the home page look like buttons**, but they do nothing.
7. **The step banner takes about 300 px on a phone** (five rows), above the content of the step.
8. **The unit step is one page of about 28,600 px.** Every unit of every turn is shown.
9. **There are 17 different font sizes** (11 px to 60 px), with no scale.

## What Changes

- **Unit list on a phone:** below 600 px, each row of the unit list is a card. The first line has the time, the speaker and the category. The text uses the full width below it. The detail, the speech act and the confidence follow, each with its name. Names in tables do not break, and counts stay with their label.
- **Section colours:** the three kinds use neutral greys and a pattern, not hues: 申論 is a light grey, 提問 is a grey with diagonal lines, 交叉詰問 is a dark grey. An unclassified turn is an outline. The section band has a legend with the four marks. The contrast test checks the new tokens, and checks that they are grey.
- **Grids:** the composition cards and the policy summary cards use `auto-fit`, so two candidates fill the row.
- **Publish button:** 「發佈到公開網站」 and 「重新發佈」 are outline buttons. Each step card has one filled button.
- **Settings save bar:** the bar floats at the bottom of the window only when there are unsaved changes or an error. With no changes, it is a plain row at the end of the page. On a phone, the floating bar is one line.
- **Home step list:** the five steps are a flat numbered list with one line of text each. They have no card, no shadow and no pointer cursor, because they are not links.
- **Phone step banner:** below 760 px, the banner is one row. Each step is its state circle. The open step also shows its name. Each step stays a button with its full name for screen readers.
- **Unit step:** each turn is folded to its first unit on one line, with a button that opens the turn and says how many units it has. 「全部展開」 and 「全部收起」 open or fold all turns.
- **Type scale:** ten font-size tokens in `app.css` (`--fs-2xs` … `--fs-hero`). The components that this change touches use them. The other components are a follow-up (design.md).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `app-shell`: tables on a phone, the candidate grids, one filled button per step card, the phone banner, the home step list, the type scale.
- `debate-sections`: the neutral marks of the section kinds and the legend of the band.
- `discourse-units`: the unit step folds each turn.
- `app-settings`: the save bar floats only with unsaved changes.

## Impact

- Styles: `src/lib/styles/app.css` (tokens, tables, band, grids, banner, home steps, unit step).
- Components: `SentenceList`, `SectionBand`, `PublishControl`, `HowSteps`, `StepBanner` (no markup change), `UnitsStep`, `SettingsPage`, `Exchanges`, `AttackMatrix` (CSS only).
- Tests: `test/style-contrast.test.ts`, component tests for the band legend, the unit list cards, the units fold, the settings bar, the publish button and the home steps; e2e tests for the units fold, the settings bar, the phone banner and the phone unit list.
- No change to the server, the API, the saved files, the explore page or the public site, except that the public site shares `app.css`, `Stats` and `Exchanges` and gets the same table and grid fixes.
