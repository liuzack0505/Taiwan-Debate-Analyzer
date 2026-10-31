# Design

## Context

See proposal.md for the reason and the scope. The mockup boards `Public` (home) and `PublicAnalysis` are the reviewed design.

The local app is a SvelteKit app built with `adapter-node` (`vite.config.ts`). Its result components (`Stats`, `AttackDetails`, `SentenceList`, `Transcript`) already take their data as props and call no API, and `Player` plays a YouTube video and reports the time. The sentences, categories and links of a run are computed from the saved files (`transcript.json`, `speakers.json`, `analysis.json`) by shared code (`buildSentences`, the units version in `analysis.json`, `eff` with the overrides). The data folder holds more than the public pages need: the reference transcript, the source address, the video description, confidence numbers.

## Goals / Non-Goals

**Goals:**
- A public site that is only static files plus JSON, so it can sit on any static host.
- One small, versioned bundle for each published analysis that holds exactly what the public pages show.
- Publishing is one explicit action in the local app and is reversible.
- Reuse the style tokens and the read-only components instead of copying them.

**Non-Goals:**
- No hosting, deployment or domain choice; no login, comments or search.
- No change to the saved run files, the analysis, or the other API routes.
- No second language and no dark-mode work beyond what the tokens already give.

## Decisions

**Bundle, not raw files.** `src/lib/shared/publish.ts` has a pure `buildBundle({ id, title, videoId, candidates, sentences, labels, overrides, links, summary })` that returns `{ version: 1, id, title, videoId, duration, candidates, sentences, labels, links, summary }`. The caller (the server) builds the sentences with `buildItems`, the same call and units version that the analysis uses, the categories are `eff` (overrides applied), and `labels` keeps only `function, topic, target, defenseType, hasEvidence, isPromise` as plain values (no confidences). Copying the run files was rejected: they hold the reference transcript, the description and the model data, and the public page would need the server-side logic to rebuild sentences. The bundle is a few hundred kilobytes for a long video.

**Server module and routes.** `src/lib/server/publish.ts` reads a run, calls `buildBundle`, and writes `examples/<id>.json` and `examples/index.json` with the same write-to-a-temporary-file-then-rename helper as `runs.ts`, serialized per folder. Routes: `GET /api/runs/:id/publish` returns `{ state: 'none' | 'current' | 'changed', publishedAt }` (it builds the bundle and compares a hash of its content with the hash kept in the index entry), `POST` publishes, `DELETE` unpublishes. All three refuse when the analysis is not done (409) and on a bad id (400). The examples folder is `process.env.EXAMPLES_DIR` or `examples/` in the working folder, and `.gitignore` does not list it.

**Local control.** `PublishControl.svelte` sits in the header of the sentence classification page next to the downloads. It reads the state when the run opens and after a category change, a restart of the analysis or a new summary, asks for confirmation before the first publish (the same confirm-bar style as the redo question), and shows the three states of the spec. The state lives in `AppState` (`publish`), not in the component, so the page survives a step change.

**Second build target.** `vite.public.config.ts` uses `@sveltejs/adapter-static` with `kit.files.routes = 'src/public/routes'`, writes to `build-public/`, and copies `examples/` into the output as `examples/`. `npm run build:public` runs it. Routes: `/` and `/a/[id]`. The `/a/[id]` route prerenders one page for each id in `examples/index.json` (`entries()` reads the file at build time), and its `load` fetches `/examples/<id>.json` in the browser as well, so a bundle that was replaced after the build still shows; an id without a file renders the "not found" state. Keeping the public routes in the app's own routes folder with `adapter-node` was rejected: the public site must not carry any API route or server code.

**Shared and new components.** Reused: `app.css` tokens (the public layout imports the same file), `Stats` (composition and attack table; gets an optional `intro` text and `headings` flag so the public page can show the design's description line), `AttackDetails`, `Player`, `Badge`, `shared/attacks.ts`, `shared/segment.ts` (`fmtTime`, `findCueIndex`). New under `src/public/`: `PublicCard`, `PublicSummary` (read-only cards with one time for each idea), `SentenceStage` (video, category bar and legend, the teleprompter, the floating card) and the two routes. The public components take the bundle as props and have no import from `src/lib/client/app.svelte.ts`, which keeps `AppState` and every API call out of the public build; a test checks the built output for `/api/`.

**Teleprompter.** `SentenceStage` keeps the current sentence index from the player time (`onTime`, 250 ms) with a binary search over the sentence start times. The scrolling area is a fixed-height box; the current line is enlarged and scrolled to the middle with `scrollTo`, unless the visitor scrolled by hand (then a "follow" button returns, like the local transcript). Fading is by distance from the current line. The floating card is one absolutely positioned element that follows the hovered or focused sentence; it opens beside the sentence, not over the current line.

**Times.** Times in the summary and the attack panel call one function that scrolls the video into view and seeks it, then sets the current sentence.

**Style.** The same tokens as the local app, so `test/style-contrast.test.ts` keeps covering them. The public page's own colors for sentences are the `--*-tint` tokens.

## Risks / Trade-offs

- [The bundle drifts from what the local app shows] → One `buildBundle` with a test that builds a bundle from a fixture run and checks the categories, the links and the absence of private fields.
- [A public bundle exposes something the user did not mean to share] → The confirmation before the first publish, the bundle holds no reference transcript or description, and a test lists the allowed keys.
- [A static host cannot serve a page for an id published after the build] → Rebuild and redeploy after publishing; the not-found state says so only in the README, not to visitors.
- [Two build targets double the build time and the maintenance] → The public build is a separate script that is not part of `npm run build` or the test setup; the tests run it once.
- [A new dependency, `@sveltejs/adapter-static`] → It is an official SvelteKit adapter and a dev dependency only.
- [YouTube thumbnails and player are outside calls] → Same as the local app; a missing thumbnail falls back to a neutral picture.

## Migration Plan

No data migration. `examples/` starts empty (a missing index is the same as an empty list). Rolling back means removing the publish control and the public build; nothing else reads `examples/`.

## Open Questions

- Which host to use for the built folder. It does not change the specs or the tasks.
