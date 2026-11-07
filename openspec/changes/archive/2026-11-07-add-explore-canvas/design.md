# Design

## Context

- The run page `/runs/[id]` loads the full run (`GET /api/runs/:id`) and opens it in the shared client store `app` (`app.openRun`). The store already derives everything the canvas needs: the units (`app.sentences`, each with `id`, `idx`, `speaker`, `start`, `cue`, `text`), the effective labels (`app.viewLabels`), the reply parent (`app.parentOf`), the judgments (`app.judgmentKeys`, `app.judgmentOf`), the follow-ups (`app.followUpOf`), the sections (`app.sections`), the candidates and colours (`app.cands`, `app.who`), and the summary (`app.summary`, whose ideas carry `sentenceIds`).
- `buildChains` in `src/lib/shared/exchanges.ts` turns the parent links into chains (trees, ordered by time). `judgmentKey(question, candidate)` gives the key of a judgment.
- The root layout always renders `SiteHeader` and `Workspace` (the step pages and the player); `app.view` says which page is open.
- A real run has about 270–480 units, about 40 chains (largest 18 units) and up to about 60 conclusion ideas.

## Goals / Non-Goals

**Goals:**
- A smooth canvas with a few hundred units on a desktop browser, without a new dependency.
- All canvas logic that can be tested without a browser (paragraphs, chain rows, line details, view maths) lives in a pure module with unit tests.

**Non-Goals:**
- Editing labels, links or verdicts on the canvas (the step pages do this).
- A phone layout; on a narrow window the page works but is not optimised.
- Playing the video on the canvas; times are shown as text.
- The public site (a later change can reuse the components).

## Decisions

1. **A nested route that reuses the store.** `src/routes/runs/[id]/explore/+page.ts` loads the run like the run page and `+page.svelte` calls `app.openRun`, then sets `app.view = 'explore'`. The root layout skips `SiteHeader` and `Workspace` and the `.wrap` container when `app.view === 'explore'`. Alternative: a separate data loader for the canvas. Rejected: it would duplicate the effective-value logic (user edits over model values) that the store already has.

2. **DOM text in a transformed world, lines in SVG.** The canvas is a viewport `div` with one child "world" `div` moved by `transform: translate(x, y) scale(k)`. The article, the statistics and the conclusion cards are normal elements in the world, so Chinese text wraps, selects and is accessible as usual. One SVG in the same world coordinates draws the lines. Alternatives: drawing everything on a 2D canvas (rejected: text layout, hit testing and accessibility by hand) or a pan/zoom library (rejected: the needed maths is small and a library adds a dependency).

3. **Positions are measured, not computed.** After layout (and after fonts load and on resize), the page measures each unit's first line box (`getClientRects()[0]` of its span) and each paragraph's box, converted to world coordinates by removing the current transform. Lines and mini-map marks use these measures. Measuring is only needed again when the layout width changes, not when the view moves.

4. **Line routing in the margins.** Chain lines leave each unit at the left edge of the article column and curve through the left margin to the unit it replies to; the bend grows with the vertical distance so long links do not overlap short ones. Conclusion lines go from the idea card on the right to the right edge of the unit. Each line has a wide transparent twin path for hovering and keyboard focus (`tabindex`, `aria-label`). Only the selected chain or idea has lines, so there are at most a few dozen paths.

5. **Line details from the existing data.** For a line from unit `c` to its parent `p`: always the reply (saved runs keep only the parent, not its confidence), whether the user changed it, and whether it is the defense of an attack (`links`); if `judgmentOf(judgmentKey(p, speaker(c)))` exists, the answer verdict and non-reply type; if `followUpOf(c)` exists, the follow-up kind. A pure function `edgeDetail` returns this, so it is unit-tested.

6. **View maths in pure functions.** `fitView(bounds, viewport)`, `zoomAt(view, point, factor, limits)` and `centerOn(view, rect, viewport, minReadable)` return a new `{x, y, k}`. Moving to a unit animates the view for about 250 ms with `requestAnimationFrame`; the readable scale is at least 0.9.

7. **Mini-map from measured boxes.** The mini-map is a small SVG that draws each paragraph as a thin bar (speaker colour), section bands, the marks of the selected units and the visible frame. Clicking or dragging converts the point back to world coordinates and centres the view there. It is not a scaled copy of the DOM, so it stays cheap.

8. **State.** A small store for the page (`selected: {kind: 'chain'|'idea', id} | null`, `focusId`, `view`, `hoverEdge`) lives in the explore component; it does not go into `app`, so leaving the page leaves nothing behind.

## Risks / Trade-offs

- [Text in a scaled `div` can look soft during zoom] → set `will-change: transform` only while a gesture or an animation runs, so the browser re-renders text sharply when it ends.
- [Measurements go stale when fonts load late or the window is resized] → measure again on `document.fonts.ready` and on a `ResizeObserver` of the article.
- [A unit spread over two lines has two boxes] → the line attaches to the first box, which is where reading starts.
- [Very long chains make many crossing lines] → the bend grows with distance and the faded rest of the text keeps the lines readable; the chain card also lets the user step through the units.
- [The store opens the full run (player and step state) on a page that does not show them] → acceptable; it is the same data the run page loads, and going back to the run is instant.
