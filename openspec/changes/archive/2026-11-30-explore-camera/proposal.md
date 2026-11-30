## Why

`ExplorePage.svelte` mixed the camera rules of the explore page with DOM measuring and drawing (about 180 lines). The rules decide where and when the canvas moves:

- the free space that the panel, the mini-map and the phone sheet do not cover;
- move to a unit, follow the playing unit (or not), keyboard focus;
- fit all, zoom, the mini-map jump;
- the move to the graph after it is measured;
- keep a drag in the section in view.

The view maths under them (`shared/camera.ts`) had unit tests, but the rules read the DOM, so only e2e tests covered them.

## What Changes

- **New `client/explore-camera.svelte.ts`:** `ExploreCamera` holds the view, the measured positions and the rules. Interface: `freeSpace`, `start`, `moveToUnit`, `follow`, `focusUnit`, `fitAll`, `zoomBy`, `jump`, `bound`, `showPendingGraph`, `graphAt`, `boxOf`, `limits`. It moves the canvas and reads the overlay sizes through `CameraIO` (`animate`, `stop`, `overlays`).
- **`ExplorePage` gives the camera the measurements** and draws from `cam.view`. It keeps the DOM measuring, the cards, the edges and the mini-map.
- **New `test/components/explore-camera.test.ts`:** the rules without a DOM.

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

`client/explore-camera.svelte.ts` (new), `components/explore/ExplorePage.svelte`, the new test, `AGENT.md`. No user-visible change.
