# Design

## Decisions

- **Fixed position, not sticky.** A sticky bar stays only inside its parent card, so it would also leave the screen. A fixed bar at the bottom does not depend on the scroll position or on the card.
- **Bottom centre.** The clicked banner is in the middle of the window. The bar at the bottom does not cover it, and it is where the save and settings bars of the app already float.
- **Same component, same ids.** `EditConfirm.svelte` is used in two steps. Only the class changes (`confirm floating`), so `#edit-confirm`, `#edit-ok` and `#edit-no` stay the same for the tests.
- **`role="alert"`.** A screen reader reads the question when the bar appears, because the user's focus stays on the banner.

## Not changed

- The redo confirmation in `StepHead.svelte` is a different bar, next to the button that opens it, so the user sees it. We did not touch it.

## Archive order

The spec delta modifies "The turn points are saved as they are made", which `remove-old-run-code` adds. Archive this change after `remove-old-run-code` (after change 3 in the list: 1 link-replies-with-haiku, 2 rerun-reply-passes, 3 remove-old-run-code, then this one).
