# Debate Analyzer — Repo Guide

You are working on a local web app that analyzes Taiwanese election platform presentations (政見發表會). The user pastes a YouTube URL; the app finds the candidates, transcribes the audio with a cloud model, lets the user mark who speaks when, splits each turn into units, classifies each unit with **Jev** (TypeSafe AI's decision model, not an LLM), and shows per-candidate statistics: how much each candidate acclaims, attacks and defends, who attacks whom, and which criticisms each candidate answered.

The classification scheme is Benoit's Functional Theory of Political Campaign Discourse (acclaim / attack / defense × policy / character), with defense strategies from Benoit's image repair theory. The domain words (run, stage, unit, turn, mock mode…) are defined in `CONTEXT.md`; use them as defined there.

## Layout

SvelteKit 3 (Svelte 5 runes, TypeScript strict, `adapter-node`), Node 22.17+, ES modules. One Node process serves the pages and the API; pages render in the browser only.

| Path | Role |
| --- | --- |
| `src/lib/server` | The backend (Node only). Step folders `transcript/`, `youtube/`, `speakers/`, `analysis/`; the core (runs, jobs, pool, model calls, settings, state) and the small steps (units, summary) at the root. |
| `src/lib/definition` | The data shapes the backend and the frontend exchange: `type/`, `stages.ts`, `label.ts`. |
| `src/lib/rule` | The rules both sides must compute the same way (turns, units, segments, exchanges, the saved-run and publish formats). Only code that both sides use. |
| `src/lib/web` | The frontend, by page → feature → layer. Pages `main/`, `workspace/`, `explore/`, `setting/`; `shared/` for what two or more pages use; the root for what every page uses. Layers: `components/`, `states/`, `utils/`. |
| `src/routes` | The local site: pages and `api/**/+server.ts`, one thin file per route. |
| `src/public` | The public read-only site, a separate static build that reads only `examples/*.json`. |
| `test`, `e2e` | Vitest (folders mirror `src/lib`) and Playwright page tests. |
| `scripts` | Start, public build, sample and measurement scripts. |
| `openspec` | Specs and change proposals (the `opsx` commands). |

Read the reference that matches your task before you change that part:

| Doc | Read it when you… |
| --- | --- |
| `docs/agents/file-map.md` | need to know what a file owns, which existing function to use instead of a new one, or how the app starts and loads its settings |
| `docs/agents/data-flow.md` | touch a step's request flow, a saved file shape, an API route, publishing or the public site |
| `docs/agents/jev.md` | change a Jev question, criterion or threshold, or add a per-unit attribute |
| `docs/agents/speakers.md` | change candidate discovery, speaker marks or skipping |
| `docs/agents/frontend.md` | change page state, navigation, overrides, video sync, colors or copy |
| `docs/agents/status.md` | need the known gaps, the untested paths or the owner's roadmap |

## Workflow

```bash
npm run dev            # Vite dev server
npm run build          # build the app into build/
npm start              # run the built app at http://localhost:3000; refuses without a build
npm run check          # svelte-check (TypeScript)
npm run format         # Biome: format the code in place
npm run format:check   # Biome: report unformatted files, change nothing
npm test               # Vitest; builds once first, SKIP_BUILD=1 skips the build
npm run test:e2e       # Playwright (uses the installed Chrome); builds once first
npm run build:public   # build the static public site into build-public/ from examples/
npm run preview:public # build:public, then serve it at http://localhost:4173
npm run sample         # regenerate static/sample.json and scripts/sample-truth.json
```

- **Imports.** Between areas of `src/lib` use `#lib/<area>/...` (the `package.json` subpath import; `$lib` does not work in Node scripts). Inside one area use relative paths. Server and shared modules import each other with relative `.ts` paths so `scripts/` can run them with Node's type stripping.
- **Settings.** `npm start` and the dev server load `.env` from the working folder; environment values win. Every step reads its settings once when it starts and passes them down.
- **Mock mode** (`MOCK=1`): no paid request at all (Jev, OpenRouter, speech recognition); every step uses its fallback. Use it to test UI changes. Its output is deliberately crude and says nothing about real accuracy. Without `TYPESAFE_API_KEY` only the classification falls back, to the keyword classifier.

## Hard rules

- **Format before commit.** Run `npm run format`; `npm run format:check` must pass. Biome is the formatter only (no lint). `src/lib/web/app.css` is left out on purpose because a test reads its one-line rules; keep its layout by hand.
- **Green before you finish.** `npm run check`, `npm test` and `npm run test:e2e` pass. Then `npm run build && npm start`, load 範例資料, run 開始分析 in mock mode, and confirm the results render with no console errors.
- **Commit messages:** write one main title of fewer than thirty words followed by a bullet list of subtitles, keep the title and every subtitle easy to read, describe what the commit did at an abstract level with no code or implementation detail, and put no session link in the message.
- **No compatibility code for old runs.** When you change or add a feature, write nothing extra so that runs saved before the change still open or work (no filling of missing fields, no reading of old file shapes, no kept controls for data the new feature no longer makes). An old run may break or show less; the owner makes a new run. Specs and designs add no "older runs work as before" requirement.
- **All UI copy is Traditional Chinese (zh-Hant-TW).** Code comments may be Chinese or English.
- **Political neutrality.** Candidate colors are deliberately not Taiwanese party colors (no DPP green, KMT blue, TPP white/teal). Copy must not favor any candidate.
- **The page only sends commands and reads state.** Long work is a server job: start it, poll `GET /api/runs/:id/progress` (memory only), load the run when it stops running, cancel through the cancel route. Never tie server work to a connection, and never poll the run files while a step runs (on Windows the reads block the saves).
- **One home for each rule.** Before you write a new loop, request helper or data structure, find the existing one in `docs/agents/file-map.md` and use it: every Jev question and threshold lives in `src/lib/server/analysis/questions.ts`, every language-model request goes through `model-call.ts`, every batch of work through `pool.ts`, every turn loop is in `rule/turns.ts`, and unit ids come only from `rule/saved-run.ts`. When you change what a file owns, update its row in the file map.
- **File placement.** A new file goes into the folder of the feature it belongs to. In `web/`, a file that two or more pages use goes to `web/shared/`, and a file every page uses to the `web/` root. Area folders are singular, layer folders plural. A new file name must be unique in the repository (no `index.ts` or `job.ts`), apart from the SvelteKit route files.
- **Text on screen is escaped.** Svelte escapes all text; keep it so, and never use `{@html}` with user or model text.
- **Default to writing no comments.** Only add one when the WHY is non-obvious — a hidden constraint, a subtle invariant, a workaround for a specific bug, behavior that would surprise a reader. Don't explain WHAT the code does (well-named identifiers handle that), don't reference tasks/PRs/callers ("added for X", "used by Y"), don't write section-divider banners (`// ── Section ──`) or module-header descriptions, and don't leave commented-out code. If removing a comment wouldn't confuse a future reader, don't write it.
