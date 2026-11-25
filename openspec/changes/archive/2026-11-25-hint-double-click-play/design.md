## Context

`ExplorePage` plays a unit with `play(id)` on `dblclick` from the article and the 攻擊 and 結論 lists. The hover card shows only for a mouse. The canvas has `touch-action: none`, and iPhone Safari does not reliably send `dblclick` for a double tap.

## Decisions

1. **Two places for the hint**: the hover card (a mouse user at the moment of use) and the 影片 tab (every user, also on a phone, where there is no hover card). No one-time notice and nothing stored in the browser.
2. **The hint only when a play can happen**: `videoId && !noSync`.
3. **Our own double tap**: `tapTwice` (`src/lib/client/double-tap.ts`) counts two `pointerup` events of `pointerType` touch on the same key within 350 ms. Mouse and pen keep `dblclick`.
4. **One play**: a browser that also sends `dblclick` would call `play` twice; `play` ignores the same unit within 600 ms.

## Risks / Trade-offs

- A short drag that ends on a unit counts as a tap; two of them within 350 ms on the same unit play the video. This is rare and harmless.
