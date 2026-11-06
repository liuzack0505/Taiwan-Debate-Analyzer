# Proposal

## Why

Every setting of the app lives in `.env`: the two API keys, the models and the pipeline parameters. To change one, the owner edits the file by hand and restarts the server, and some values (context sizes, the confidence threshold, the merge length, the audio chunk length) are not settings at all but constants in the code. The reviewed design (canvas "Debate Analyzer UI", artboard 設定) has a settings page that shows and changes them from the browser.

## What Changes

- A new page `/settings`, reached from a new 「設定」 link in the site header next to 「首頁」. It follows the design: the title 設定, a side list of the three sections (API 金鑰, 模型, 流程參數), and a sticky bar at the bottom that says how many changes are not saved, with 「全部恢復預設」 and 「儲存設定」.
- **API 金鑰**: one card per key, OpenRouter (finding candidates, transcription, speaker suggestions, unit split, policy summary) and TypeSafe (Jev, classification). Each card has a state chip, a password field, 「顯示」, and a link to get a key. The page never receives a saved key back from the server: it shows only whether one is set and its last 4 characters. OpenRouter has 「測試連線」, which checks the key with OpenRouter's free key-info endpoint; TypeSafe shows only 已設定 or 尚未設定 (no test, so no Jev cost).
- **模型**: one row per model with 「還原預設」: the text model (finding candidates, speaker suggestions, policy summary; `OPENROUTER_MODEL`, default Claude Haiku 5.5), the unit split model (`SPLIT_MODEL`), speech to text (`TRANSCRIBE_MODEL`) and the Jev model (`JEV_MODEL`). The design's separate rows for finding candidates and the summary are one row, because they share one model since the last change.
- **流程參數**: steppers for the concurrent Jev requests (8), sentences per batch (20), context sentences before (4) and after (2), the short-unit merge length (10 characters), concurrent turns in the unit split (4) and concurrent candidates in the summary (4); a slider for the confidence threshold (50%); and a collapsed 進階 row with the audio chunk length (120 s) and the keyword cap for the speech model (30). Each value has a range the server enforces.
- 「儲存設定」 writes the changed values to the project's `.env` (other lines and comments stay) and the server uses them at once, with no restart. A step that is already running keeps the values it started with.
- Values that were constants in code (context sizes, threshold, merge length, chunk length, keyword cap) become settings with today's values as defaults, read when a step starts.

## Capabilities

### New Capabilities

- `app-settings`: the settings page, what it shows and changes, how keys are kept secret, how saving writes `.env` and when new values take effect.

### Modified Capabilities

- `app-shell`: the header gets a 「設定」 link.
- `app-runtime`: settings can also be changed from the settings page while the app runs, and a saved change applies without a restart.

## Impact

- Code: new `src/routes/settings/+page.svelte` and `src/lib/components/SettingsPage.svelte`; new `src/lib/server/settings.ts` (the list of settings with defaults and ranges, reading the current values, writing `.env`) and `src/routes/api/settings/+server.ts` (GET, PUT) and `src/routes/api/settings/test/+server.ts` (POST, OpenRouter key check); `SiteHeader.svelte`; modules that read a setting once at load (`jev.ts`, `analysis.ts`, `unit-split.ts`, `summary-job.ts`, `cloud-asr.ts`, `questions.ts`, `segment.ts`) read it when a step starts; `/api/config` reports the threshold, context and merge length from the settings.
- Tests: unit tests for reading, validating and writing settings (a temporary `.env`), route tests (keys never returned, bad values refused), component tests for the page, e2e for saving and the header link.
- Docs: `README.md`, `README.en.md`, `AGENT.md`, `.env.example` (the new setting names).
- Security: the page sends keys to the local server only; the server writes them to `.env` and never returns them.
