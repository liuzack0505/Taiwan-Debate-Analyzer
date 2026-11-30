## Context

Candidate H2 of the second architecture review. It follows round 1 candidate 7, which took the selection out of the page into `ExploreController`. The camera is the other half of the page's logic.

## Goals / Non-Goals

**Goals:** the camera rules behind a small interface, tested with fake measurements; a smaller `ExplorePage`.

**Non-Goals:** changes to what the user sees; the cards, the edges and the mini-map drawing stay in the page.

## Decisions

1. **The camera reads a part of the controller** (`CameraHost` = `chain`, `inGraph`, `pending`, `takePending`, `userMoved`), not a copy. The tests use the real controller, so the `$derived` values follow its state.
2. **The DOM stays in the page.** The page measures and writes `vp`, `world`, `units`, `article` and `graph`. The camera asks for the overlays (`overlays()`: the mini-map width and the phone sheet top) when it computes the free space, because they change with the layout.
3. **`showPendingGraph` is called from a page `$effect`.** It reads the values it waits for, so the effect runs again when one changes; the move itself is in `untrack`.
4. **`follow` checks `ready`** (before, only the page effect did): a follow before the first view does nothing.
5. **`view` and `panelOpen` are fields of the camera,** bound by `ExploreCanvas` and `ExplorePanel` (`bind:view={cam.view}`).

## Risks / Trade-offs

The camera behaviour must stay the same. The e2e tests of the explore page cover it; the new unit tests cover each rule.
