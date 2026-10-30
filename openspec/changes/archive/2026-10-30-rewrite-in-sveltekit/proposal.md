# Proposal

## Why

The page is one 1,500-line script with a global state object and hand-built HTML strings, and the server is a separate Express file; both are hard to change safely and cannot share types. The owner also wants a public, read-only site of processed debates later, which needs result views that can render without the editing tools and data loading that can run at build time. Rewriting in SvelteKit now gives one typed codebase that can do both.

## What Changes

- Rewrite the web app in SvelteKit (Svelte 5) with TypeScript, built with `adapter-node` and run as one Node process.
- Move the server into SvelteKit: every route of `server.js` becomes a SvelteKit endpoint with the same path, method, request body, response body and status codes, except the changes below. **BREAKING** (for developers only): Express and `server.js` are removed.
- Separate the page from the server work: the page only sends commands and reads state. **BREAKING** (API): NDJSON streaming and cancel-on-disconnect are removed. Transcription becomes a server job like the analysis: `POST /api/transcript` answers `202 { runId }` at once, progress comes from `GET /api/runs/<id>/progress`, and `POST /api/runs/<id>/transcript/cancel` cancels it. `/api/candidates` and `/api/speakers` answer plain JSON and finish on the server even when the page is closed.
- Convert `lib/` to TypeScript under `src/lib/server/`; move `public/segment.js` (used by the server and the page) to `src/lib/shared/`. Behaviour of these modules does not change.
- Rebuild the page as Svelte components that keep the current CSS (light/dark variables, neutral candidate colors) and all Traditional Chinese copy. The result views (transcript with video sync, speakers, sentence list, statistics) get a read-only mode, and a saved run is loaded by a load function so that a later change can run it at build time.
- Add an address for each saved analysis: `/runs/<id>` opens that run, and opening a run from the list changes the address.
- **BREAKING** (for developers only): `npm start` runs the built app, so it needs `npm run build` first; `npm run dev` uses the Vite dev server instead of the custom live reload, and editing a server file during development no longer kills a running analysis.
- Port all tests to TypeScript; add browser tests (Playwright) for the main page flows.
- Update `AGENT.md` and the READMEs (the rule "no build step, no framework" is replaced).

Not in this change: publishing analyses, the static read-only site, and GitHub Pages deployment (a second change).

## Capabilities

### New Capabilities
- `app-runtime`: how the app is built, started, configured and developed: one process, API keys from `.env`, large request bodies accepted, running jobs survive a development reload, and server work never depends on the page connection.

### Modified Capabilities
- `analysis-runs`: "Reopen and resume" gains an address for each run (`/runs/<id>`); new requirements make the transcription a server job with progress read from the server and an explicit cancel.
- `audio-transcription`: progress is read from the server's progress report, and a failure is recorded on the transcript step instead of failing an open request.
- `speaker-identification`: leaving the page no longer cancels the candidate search.

## Impact

- Code: `server.js`, `lib/*.js`, `public/*` are replaced by `src/` (routes, components, `lib/server`, `lib/shared`), `svelte.config.js`, `vite.config.ts`, `tsconfig.json`; `lib/devreload.js` is removed.
- Dependencies: add `@sveltejs/kit`, `@sveltejs/adapter-node`, `svelte`, `vite`, `typescript`, `svelte-check`, `@playwright/test`, a TypeScript test runner setup; remove `express`.
- APIs: `POST /api/transcript` now answers `202 { runId }` instead of streaming the result; new `POST /api/runs/<id>/transcript/cancel`; `GET /api/runs/<id>/progress` also reports the transcription; no route streams NDJSON. All other paths and payloads stay the same. The only client is this app's page.
- Data: `data/` format unchanged; all old runs (units v1/v2/v3, pasted, caption, Whisper and sample runs) still open.
- Scripts: `npm run build`, `npm start`, `npm run dev`, `npm test`, `npm run check`; `scripts/*.mjs` that import `lib/` must point at the new paths or be removed.
