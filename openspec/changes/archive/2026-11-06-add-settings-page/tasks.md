# Tasks

## 1. Settings on the server

- [x] 1.1 Add `src/lib/server/settings.ts`: the `SETTINGS` registry (env name, group, label, description, unit, kind, default, range) with the values in the spec; `setting(env)` (current value or the default, numbers clamped); `publicSettings()` (keys only as `set` and `last4`). Unit tests: defaults, invalid and out-of-range values fall back or clamp, keys are never in `publicSettings()`.
- [x] 1.2 `saveSettings(changes)`: validate all first (400 on any bad value: unknown name, empty model, whitespace or `#` or newline, number out of range); write `.env` (replace the line, add a missing one after a commented one or at the end, keep all other lines; temporary file then rename; one save at a time); set `process.env` only after the write succeeds. The path is `SETTINGS_ENV_FILE` or `<cwd>/.env`. Unit tests on a temporary file: lines and comments kept, a new line added, a failed write changes nothing.
- [x] 1.3 Routes: `GET` and `PUT /api/settings`, `POST /api/settings/test` (OpenRouter `GET /api/v1/key` with the typed or saved key; `OPENROUTER_KEY_ENDPOINT` for tests; `ok` / `invalid` / `unreachable`). Route tests with a fake OpenRouter: no response body holds a key, a bad value is refused, a save shows in the next GET and in `.env`.

## 2. Steps read settings when they start

- [x] 2.1 Replace the load-time reads and constants with `setting()`: `JEV_MODEL`, `JEV_CONCURRENCY` (`jev.ts`), `ANALYSIS_BATCH` (`analysis.ts`), `CONTEXT_BEFORE`, `CONTEXT_AFTER`, `LOW_CONFIDENCE` (`questions.ts`), `UNIT_SPLIT_CONCURRENCY` (`unit-split.ts`), `SUMMARY_CONCURRENCY` (`summary-job.ts`), `CHUNK_SECONDS` and `ASR_KEYWORD_MAX` (`cloud-asr.ts`); the existing model getters read through `setting()`.
- [x] 2.2 Each job takes a snapshot when it starts (analysis, units, summary, transcription, speaker suggestions) and passes the values down; remove the module constants. Test: a setting saved while a fake analysis runs is not used by that analysis but is used by the next.
- [x] 2.3 Merge length: `buildSentences` takes `minChars`; the unit job and the analysis save the `minUnitChars` they used in `units.json` and `analysis.json`; the page rebuilds a run's units with the saved value (default 10 when none). Test: after changing the setting, a saved analysis still shows the same units and labels.
- [x] 2.4 `/api/config` reports `lowConfidence`, `contextBefore` and `minUnitChars` from the settings.

## 3. Page

- [x] 3.1 `SiteHeader.svelte`: links 「首頁」 and 「設定」, the open page marked with `aria-current="page"`.
- [x] 3.2 `src/routes/settings/+page.svelte` and `src/lib/components/SettingsPage.svelte` following the design artboard: title, side list, 「API 金鑰」 cards (chip, password field, 顯示, 測試連線 for OpenRouter only, link to get a key, note), 「模型」 rows with 還原預設, 「流程參數」 steppers (disabled at the limits), the threshold slider, 「進階」 with 展開, and the sticky bar with the count and names of unsaved changes, 還原 and 儲存設定 (disabled with no changes); errors shown in the bar; after saving, reload the values and `/api/config`.
- [x] 3.3 Component tests: the sections and their values, a change counted and named in the bar, a change set back no longer counted, 全部恢復預設, steppers stop at the limits, the TypeSafe card has no test button, a saved key shows 已設定 and its last 4 characters with an empty field.

## 4. Docs and checks

- [x] 4.1 `.env.example`: the new names (`CONTEXT_BEFORE`, `CONTEXT_AFTER`, `MIN_UNIT_CHARS`, `LOW_CONFIDENCE`, `CHUNK_SECONDS`, `ASR_KEYWORD_MAX`) with their defaults. `README.md`, `README.en.md`: the settings page, that it writes `.env`, that a shell variable wins again after a restart. `AGENT.md`: the file map and the settings flow.
- [x] 4.2 E2E: the header link opens the page; change the batch size, see the bar, save, reload and see the new value; setting a change back drops it. Run `npm run check`, `npm test` and `npm run test:e2e`; all pass.
