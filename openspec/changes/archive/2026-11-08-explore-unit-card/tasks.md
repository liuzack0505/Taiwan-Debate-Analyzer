# Tasks

## 1. Card content

- [x] 1.1 Add `unitCard(id, { labels, overrides, edits })` to `src/lib/shared/explore.ts`. Verify: unit tests in `test/explore.test.ts` for a unit without a label (null), a model-only unit, a changed category and a changed topic.

## 2. Hover and card

- [x] 2.1 In `ExploreArticle.svelte`, remove the `title` of a unit and add `onHover(id, el)` / `onLeave(id)` on `pointerenter` / `pointerleave` for mouse and pen. Verify: `npx svelte-kit sync && npx svelte-check` has 0 errors.
- [x] 2.2 In `ExplorePage.svelte`, add the 1000 ms timer and the card `#unit-card` (speaker and time, 類別 and 主題 with whole-percent confidences, the 「使用者改過，模型：…」 line when changed), placed below the unit's first line box or above it, inside the window and right of the open panel, `pointer-events: none`. Verify: e2e in 3.1.
- [x] 2.3 Close the card and clear the timer on leave, on `onUserMove`, on every `animateTo` of the page and on a tab change; do not start the timer while dragging. Verify: e2e in 3.1.

## 3. Tests

- [x] 3.1 Add e2e tests in `e2e/explore.spec.ts`: a 1-second rest on a candidate unit shows the card with the category and topic names and two percentages; a short hover shows no card; a moderator unit shows no card; keyboard focus shows no card; leaving and dragging close it; units have no `title`; after a category change in the results step, the card shows the user's value and the model line. Verify: `npx playwright test e2e/explore.spec.ts` passes.
- [x] 3.2 Run `npx vitest run`, `npx svelte-kit sync && npx svelte-check` and `npx playwright test`. All must pass. Tests use only scratch data and examples folders, never the real `data/`, `examples/` or `.env`.

## 4. Check and docs

- [x] 4.1 Open the explore page of a copy of a real run in a scratch `DATA_DIR` (with `MOCK=1`, read-only), rest on a unit and take a screenshot of the card; save it in the scratchpad.
- [x] 4.2 Update README.md, README.en.md and AGENT.md for the hover card.

## Workflow follow-up

- `/opsx:archive`, then commit and push when the user asks.
