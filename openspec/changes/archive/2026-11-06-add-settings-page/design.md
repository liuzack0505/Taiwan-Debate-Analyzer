# Design

## Context

See proposal.md for the motivation. Today:

- `.env` is loaded once at start (`scripts/start.mjs` for `npm start`, `src/lib/server/env.ts` in development; environment values win).
- Some settings are read at call time (`OPENROUTER_API_KEY`, `TYPESAFE_API_KEY` through `isMock()`, `OPENROUTER_MODEL`, `SPLIT_MODEL`, `TRANSCRIBE_MODEL`), others once when a module loads (`JEV_MODEL`, `JEV_CONCURRENCY`, `ANALYSIS_BATCH`, `UNIT_SPLIT_CONCURRENCY`, `SUMMARY_CONCURRENCY`).
- Some are constants in code: `CONTEXT_BEFORE` 4 and `CONTEXT_AFTER` 2 (`questions.ts`), `LOW_CONFIDENCE` 0.5 (`questions.ts`, sent to the page by `/api/config`), `MIN_UNIT_CHARS` 10 (`shared/segment.ts`, used by `buildSentences` on both the server and the page), `CHUNK_TARGET` 120 and `MAX_HINTS` 30 (`cloud-asr.ts`).
- The site header (`SiteHeader.svelte`) has the brand and one link, 首頁.

The design artboard is `Settings.dc.html` in the canvas "Debate Analyzer UI". Its model rows predate the one-model change; this design maps them to today's settings.

## Goals / Non-Goals

**Goals:**
- One server module owns the list of settings: env name, group, label, default, kind and range. The page, the routes and the steps all read from it.
- A saved value is used from the next step on, with no restart; a running step keeps what it started with.
- Keys never leave the server.

**Non-Goals:**
- No settings per run, no history of settings, no import or export.
- No test for the TypeSafe key (the owner chose this: a test would cost a Jev request).
- No way to clear a key from the page (delete it from `.env` by hand).
- Settings that are not in the design stay out (`DATA_DIR`, `PORT`, endpoints, `OPENROUTER_EXTRA_BODY`, test-only values).

## Decisions

1. **`src/lib/server/settings.ts` is the registry.** `SETTINGS`: one entry per setting `{ env, group: 'keys' | 'models' | 'pipeline' | 'advanced', label, desc, unit?, kind: 'key' | 'model' | 'int' | 'percent', default, min?, max? }`, with the values in the spec. `setting(env)` returns the current value from `process.env`, or the default when it is missing or invalid (a number is clamped to its range). The existing getters (`modelName()`, `splitModel()`, `transcribeModel()`, `isMock()`) keep their names and read through it. *Alternative:* keep reading `process.env` everywhere. Rejected: the defaults and ranges would be spread over many files again.

2. **Read at step start, pass down.** Each job takes a snapshot when it starts and passes the values down instead of reading module constants: the analysis job (Jev model and concurrency, batch size, context before and after, merge length), the unit job (split model, concurrency, merge length), the summary job (text model, concurrency), the transcription (model, chunk length, keyword cap), the speaker suggestions (text model, split concurrency). The module constants (`CONCURRENCY`, `BATCH`, `CONTEXT_BEFORE`, `CHUNK_TARGET`, `MAX_HINTS`, `SPLIT_CONCURRENCY` and so on) are removed. This is what makes "a running step keeps its values" true.

3. **The merge length is saved with the work it shaped.** `MIN_UNIT_CHARS` decides how units are built from sentences, on the server and again on the page, and the labels of an analysis are keyed by those units. So the unit job and the analysis save the value they used (`units.json` and `analysis.json` get `minUnitChars`), and the page rebuilds a run's units with the saved value, not the current setting. `buildSentences` takes `minChars` as an option (default the current 10). Without this, a changed setting would silently shift every saved run's units. A run made before this change has no saved value and uses the default, which is today's value; no compatibility code beyond that default.

4. **Writing `.env`.** `saveSettings(changes)`: validate every change first (known env name; a key or model: non-empty, no whitespace, no `#`, no newline; a number: an integer in range; the threshold: 0–100); refuse the whole request with 400 on any error. Then read `.env`, replace the line of each changed setting (`NAME=value`; a commented `# NAME=` line stays a comment and a new line is added after it, or at the end), write the file to a temporary name in the same folder and rename it over `.env`. Only after the write succeeds, set `process.env[NAME]` for each change. If the write fails, return 500 and change nothing. The file path is `path.join(process.cwd(), '.env')`; tests set `SETTINGS_ENV_FILE` to a temporary file. A save runs under one lock so two saves cannot interleave.

5. **Routes.** `GET /api/settings` → `{ groups: [...], values: { NAME: { value?, set?, last4?, default } } }`: a key gives only `set` and `last4`. `PUT /api/settings` with `{ NAME: value, ... }` → the same shape after saving. `POST /api/settings/test` with `{ key? }` → `{ state: 'ok' | 'invalid' | 'unreachable', at }`: `GET https://openrouter.ai/api/v1/key` with the typed key or the saved one (the endpoint can be changed with `OPENROUTER_KEY_ENDPOINT` for tests). The routes are local like the rest of the API; they add no login.

6. **Page.** `src/routes/settings/+page.svelte` renders `SettingsPage.svelte`, which keeps its own state (loaded values, edits, test results) and does not use the run store. Layout and styles follow the design artboard with the app's existing tokens (cards, pill buttons, low contrast). Steppers are real buttons with `aria-label`; the slider is an `<input type="range">`; 「進階」 toggles with `aria-expanded`. The bottom bar lists the labels of the changed settings.

7. **Page values that come from settings.** `/api/config` reports `lowConfidence`, `contextBefore` and `minUnitChars` from `setting()`, so the results' low-confidence notice and the estimates follow the saved values; the page reads `/api/config` again after a save.

## Risks / Trade-offs

- [Keys travel from the page to the server in a request body] → the server is local; the key is never logged, never stored anywhere but `.env`, never returned.
- [Changing the merge length or context changes what new analyses mean] → only new work uses it; the section says so; decision 3 keeps saved runs consistent.
- [An environment variable set in the shell overrides `.env` at the next start] → after a save `process.env` holds the saved value, so it applies now; on restart the shell value wins again, as `app-runtime` says. The README says so; the page does not detect it.
- [Two browser tabs save at once] → saves are serialized; the later one wins for the same setting.

## Migration Plan

None. The new settings default to today's constants, so nothing changes until the owner saves a different value.
