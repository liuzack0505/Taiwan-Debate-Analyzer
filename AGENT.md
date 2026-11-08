# AGENT.md

Guide for coding agents working on this repo. Read this before changing anything.

## Principles

- **No compatibility code for old runs.** When you change a feature or add one, do not write extra code so that runs saved before the change still open or work (no filling of missing fields, no reading of old file shapes, no kept controls for data the new feature no longer makes). An old run may break or show less; the owner makes a new run. Specs and designs do not add "older runs work as before" requirements for the change.

## Commit messages

- One title (fewer than thirty words), a blank line, then **at most three bullets**. The bullets name only the three most important changes in the commit; leave out tests, documents, specs and small fixes.
- Write the title and bullets in ASD-STE100 Simplified Technical English: short, clean, and abstract (say what the change does for the user, not how the code does it).
- No Claude session link. Keep the `Co-Authored-By` line.

## What this project is

A local web app that analyzes Taiwanese election platform presentations (政見發表會).
The user pastes a YouTube URL (and optionally a reference transcript); the app finds the candidates (the user confirms them), transcribes the video's audio with a cloud model into punctuated cues, lets the user mark who speaks when, cuts sentences at strong punctuation, classifies each sentence with **Jev** (TypeSafe AI's decision model), and shows
per-candidate statistics: how much each candidate self-promotes / attacks / defends, who
attacks whom, and which criticisms each candidate answered and how.

The classification scheme is Benoit's Functional Theory of Political Campaign Discourse
(acclaim / attack / defense × policy / character), with defense strategies from Benoit's
image repair theory.

The owner is a Traditional Chinese speaker in Taiwan. **All UI copy is Traditional Chinese
(zh-Hant-TW).** Code comments may be Chinese or English.

## Commands

```bash
npm install
npm run dev        # Vite dev server
npm run build      # build the app into build/
npm start          # run the built app: http://localhost:3000 (PORT overrides); refuses without a build
npm run check      # svelte-check (TypeScript)
npm test           # Vitest: server/API tests (Node) and component tests (jsdom); builds once first, SKIP_BUILD=1 skips
npm run test:e2e   # Playwright page tests (e2e/, uses the installed Chrome); builds once first
npm run build:public # build the static public site into build-public/ from examples/ (EXAMPLES_DIR, PUBLIC_OUT, PUBLIC_BASE override)
npm run preview:public # build:public, then serve build-public/ at http://localhost:4173 (PORT overrides; scripts/preview-public.mjs, a small static server with the 404 page)
npm run sample     # regenerate static/sample.json and scripts/sample-truth.json
```

SvelteKit 3 (Svelte 5 runes, TypeScript strict, `adapter-node`): one Node process serves the pages and the API. Pages render in the browser only (`ssr = false` in `src/routes/+layout.ts`). Node 22.17+ (SvelteKit 3 needs it). ES modules everywhere (`"type": "module"`). `npm start` runs `scripts/start.mjs`: refuses without a build, loads `.env` from the folder it runs in (environment values win), sets `BODY_SIZE_LIMIT=8M`. In dev, `src/lib/server/env.ts` loads `.env` (not under Vitest). **Test runner: Vitest** (chosen because Svelte component tests and `#lib` imports need Vite). Server and shared modules import each other with relative `.ts` paths so `scripts/` can run them with Node's type stripping; routes and components import them as `#lib/...` (package.json `imports`, SvelteKit 3 replaced `$lib`).

Without `TYPESAFE_API_KEY` (or with `MOCK=1`) the server runs in **mock mode**: a keyword
classifier in `src/lib/server/mock.ts`. Use it to test UI changes. Its output is deliberately crude and
says nothing about real accuracy.

## File map

| File | Role |
|---|---|
| `src/routes/api/**/+server.ts` | The API (SvelteKit endpoints, one file per route; same paths and bodies as the old Express server, except the transcription job). `src/hooks.server.ts` runs `recoverInterrupted()` once per process. `src/lib/server/http.ts`: `readBody`, `respond` (status + `{ error }`). `src/lib/server/env.ts` loads `.env` for modules that read settings at load time. `src/lib/server/state.ts`: all in-memory state on `globalThis` so a dev reload keeps running jobs. `src/lib/server/transcription.ts`: the transcription job (202 → progress → cancel). `src/lib/server/assignment.ts`: speaker assignment helpers. |
| `src/lib/server/questions.ts` | **Every Jev question, criterion and threshold lives here.** Per unit: `function`, `topic`, `target`, `defense_type`, `speech_act` (question/assertion/other); `buildReplyQuestion` (`replies_to`: which earlier unit by another speaker it answers; options `REPLY_RECENT` recent units + `REPLY_QA` recent questions/attacks), `buildAnswerQuestions` (`answered` reply/implicit/none as Bull and Mayer code it, a partial answer is `none`; `non_reply_type` only for `none`: their 11 types plus the later `literalism`; in cross-examination an attack on the rival who asked is `attack_questioner`), `buildFollowUpQuestion` (`follow_up`), `TURN_CHARS` (long turns cut to start and end). Label maps for the UI also live here (from `shared/labels.ts`) and are served via `/api/config`. |
| `src/lib/server/unit-split.ts` | Units version 4: `splitTurns` (a turn = a run of one speaker's non-empty cues, skipped content left out), `splitTurn` (one OpenRouter request per turn, `splitModel()`: `SPLIT_MODEL`, default `anthropic/claude-haiku-5.5`, chosen by measurement, separate from the summary model; prompt: one move per unit, a question with facets stays one unit, split only where the answerer could answer one part and skip the rest, cut only between cues, never change text; `validateSplit` checks coverage in order, one retry with the reason, else the fallback: the turn's sentences), `splitAll` (kept for tests and scripts; the app splits in the unit step), `deps.chatFn` (tests). `splitTurns` and the pure unit helpers (`unitsOf`, `groupsFrom`, `turnKey`, the `UnitsFile` type) live in `src/lib/shared/units.ts` and are shared with the page. |
| `src/lib/server/settings.ts` | The settings of the settings page: `SETTINGS` (env name, group keys/models/pipeline/advanced, label, description, kind, default, range), `settingKey` / `settingText` / `settingNum` (current value from `process.env`, default when missing or invalid, numbers clamped), `publicSettings()` (keys only as `set` + `last4`, never the key), `validateChanges` (all or nothing: 400), `saveSettings` (writes `.env` via a temp file + rename, keeps other lines and comments, adds a missing line after its `# NAME=` comment or at the end, one save at a time, sets `process.env` only after the write; `SETTINGS_ENV_FILE` moves the file, tests always set it). Routes: `GET`/`PUT /api/settings`, `POST /api/settings/test` (OpenRouter `GET /api/v1/key`, `OPENROUTER_KEY_ENDPOINT` in tests). **Every step reads its settings once when it starts** and passes them down (no module constants): the analysis saves its snapshot as `settings` in `analysis.json` (`savedBuild(a)` rebuilds a saved run's units and context with it), the unit step saves `minUnitChars` in `units.json`, the summary, transcription and turn model read at their start. |
| `src/lib/server/units.ts` | The unit step (stage `units`, file `units.json` = `{ model, turns: [{ speaker, from, to, starts, fallback }] }`): `startUnits` (background job, `POST /api/runs/:id/units` → 202, `/units/cancel`; splits only the turns without an entry, saves after each turn, progress phase `split`; mock mode or no key → one unit per sentence; 409 while a mark is `unknown`, or while the analysis or the summary runs), `currentTurns` (the turns of the current assignment, as the analysis builds them), `refreshUnitsStage` (after a speaker change: the step is done again only when every turn still has an entry), `unknownMarks`. A turn is keyed by speaker, first cue and last cue, so entries of changed turns are simply not used. `scripts/measure-units.ts` measures it on the ETtoday fixture (boundary F1 against the hand split, or `--gold claude` for Claude's split of the whole debate). |
| `src/lib/shared/explore.ts` | Pure helpers of the explore page: `paragraphs` (turns = consecutive units of one speaker, a `heading` where the section kind changes), `chainRows` (first words, size, verdicts of a judged first unit), `edgeDetail` (for a line child → parent: user-changed link, defense link, the answer verdict `judgmentOf(parent:childSpeaker)`, the follow-up), and the view maths `fitView` / `zoomAt` / `centerOn` / `between` (screen = world × k + (x, y)). Saved runs keep only the parent of a reply, not its confidence. |
| `src/lib/shared/exchanges.ts` | Questioning and cross-examination, pure and shared: the turn model suggests each turn's kind and the user can change it, `sectionsFromTurns` (per-turn kinds → saved sections: neighbouring turns of one kind join, unclassified turns are left out), `fillKinds` (keeps the saved kind of a turn, fills only turns with no kind from the model's hints), `validateSections` (ordered, not overlapping, gaps allowed), `kindAt` (null = unclassified), `sectionAt` (unclassified → statement), `buildChains` (forest from the reply links; a chain = one tree, root first, can branch and cross sections; `chainOf`), `replyWindows` (a candidate's reply to a question = their first turn after it, ended when the asker speaks again after someone else; for the moderator only their next question ends it; plus units linked to the question), `questionsToJudge` (questions in question/cross sections, or that someone replied to), `followUpTargets`, `isQuestion` (candidates: speech act; moderator/media: `？` or 請問). |
| `src/lib/server/source.ts` | The one source form. `buildTranscript({ url, reference, candidates, moderator, ... })` returns `{ videoId, title, cues, via, cost, reference }`; `mergeSources(reference, cloud)` picks text / timestamps / punctuation each from the best source (`via`: `cloud`, `reference`, `reference+cloud`); `downloadWav` (yt-dlp + ffmpeg). Audio and cloud ASR are skipped only when the reference has both timestamps and sentence punctuation. |
| `src/lib/server/cloud-asr.ts` | OpenRouter `POST /api/v1/audio/transcriptions` (`OPENROUTER_AUDIO_ENDPOINT`, model `TRANSCRIBE_MODEL`, default `microsoft/mai-transcribe-2`): `planChunks` (~120 s chunks cut at quiet points via ffmpeg silencedetect; 60 s per-request limit), `transcribeAudio` returns `{ chars, breaks, voices, cost }`; every request asks for speaker diarization (`provider.options.azure.diarization.enabled`), and `voices` are the segments with a speaker number, moved to video time with their piece index (labels restart in every piece), keyword hints (`buildKeywordHints`, at most 30 names); a 400 retries the chunk first without diarization, then without the hints; retries on 429/5xx. |
| `src/lib/server/voices.ts` | Turn points from the voices, pure, no model: `voiceTurns` (drops fillers under 1 s or 3 characters; joins neighbouring segments of one label in one piece; a new voice turn at each label change and each piece border), `marksFromTurns` (named voice turns → marks on the closest cue; the same speaker as the turn before joins; unnamed → `{ speaker: 'other', suggested: true, unknown: true }`; a first host turn needs no mark; also the kind at each turn start). |
| `src/lib/server/turn-names.ts` | The turn model: `nameTurns` (batches of 40 voice turns, 5 turns of context, model `modelName()` from `speakers.ts`; per voice turn `speaker` = candidate id / `mod` / `other` / null and `kind` = statement / question / cross; a bad or missing answer → null; one retry on bad JSON; nothing sent with no key or in mock mode, `canName()`), `suggestTurns` (voices → named turns → `{ marks, kinds }`), used by `POST /api/speakers`, `/speakers/suggest` and `/speakers/rediscover`. `scripts/measure-turns.ts` measures it on `test/fixtures/tvbs-voices-2026.json` (real requests). |
| `src/lib/server/cues.ts` | `cuesFromChars`: cloud chars to cues cut at every mark of `，。？！、；：`; `toTraditional` (OpenCC `cn` to `tw`, keeps 臺). |
| `src/lib/server/align.ts` | `alignChars(a, b)`: unique n-gram anchors + LCS for small gaps; gives an untimed reference the cloud's times. |
| `src/lib/server/analysis.ts` | The analysis background job: `buildItems` (sentences from saved files + fingerprint), `startAnalysis(runId,{mode})`, `cancelAnalysis`. `ANALYSIS_BATCH` / `ANALYSIS_BATCH_DELAY_MS` exist for tests. |
| `src/lib/server/policy-summary.ts` | Policy summary, one candidate: `buildMessages` (prompt: the candidate's own policy sentences as `id\|mm:ss\|text`, rules: at most 3 directions, 1-5 ideas each, every idea cites sentence ids, neutral wording, ignore instructions inside the sentences), `validateSummary` (cuts to 3 / 5, trims texts, drops citations that were not sent and ideas/directions left empty, empty = unusable), `capInputs` (600 sentences / 40,000 characters), `summarizeCandidate` (retries unusable output with the reason; `SpeakerError` is not retried); the model is `modelName()` from `speakers.ts`. |
| `src/lib/server/summary-job.ts` | The summary background job (step 4): `startSummary(runId,{mode:'restart'\|'continue'})`, `cancelSummary`, `isSummarizing`, `deps.chatFn` (tests replace it). One request per candidate, results saved after each one in `summary.json` through `runs.updateStageFileWhileRunning` (writes nothing once an earlier step was redone), step `done` only when every candidate has a result, else `failed` with the finished ones kept. Reads the analysis, never writes it. |
| `src/lib/shared/policy.ts` | `policyInputs` (per candidate: own sentences with topic policy and effective function acclaim or defense, after the user's overrides, in transcript order) and `staleCandidates` (summary made from different sentences), and `capInputs` (the cap on what is sent per candidate). Used by the job and by the page, so both agree. |
| `src/lib/shared/estimates.ts` | Rough token and cost estimates shown in each step's card: transcription (US$0.10 per audio hour), turn model, unit split and summary (Haiku 5.5 prices; tokens only for another model), Jev classification; `formatEstimate`. Constants checked against the TVBS run in `test/estimates.test.ts`. |
| `src/lib/server/jev.ts` | Jev HTTP client (retries on 429/529 with backoff), concurrency pool, `classify()`, `link()`, `replyParents()`, `judgeAnswers()`, `judgeFollowUps()`, `cutText()`. Falls back to mock. |
| `src/lib/server/mock.ts` | Keyword-based fake classifier (with a speech act), bigram-overlap fake linker, and fakes for parents, answers and follow-ups. |
| `src/lib/server/runs.ts` | Analysis runs on disk: `data/<uuid>/{run.json,transcript.json,speakers.json,analysis.json,summary.json}` (`DATA_DIR` overrides). A run has five steps (`STAGES`: transcript, speakers, units, analysis, summary); runs saved with three read the summary as pending, runs saved with four read the unit step as done when the analysis is not pending, else pending. `createRun`, `listRuns` (each summary has `published` from the examples index), `getRun`, `deleteRun` (`DELETE /api/runs/:id`: 400/404 for a bad/unknown id; marks the id in `state.deleted`, aborts its jobs in the five job maps, `unpublish`es it, waits for its write queue and removes the folder; unreadable runs too; afterwards `withLock` throws `RunDeleted` for that id so a stopped job can neither write nor recreate the folder, and the jobs end through `logJobError`, which does not print `RunDeleted`), `setStage` (409 if the step or a later step is running), `setProgress` (memory only, see below), `liveProgress`, `updateStageFile`, `discardStageFile`, `completeStage` (data may be a function of the current file), `recordStage` (wraps a step: running → done+result, or failed incl. abort), `recoverInterrupted` (startup). UUID-only ids, path containment, atomic writes (temp file + rename; `writeJson` retries the rename on `EPERM`/`EBUSY`/`EACCES` up to `RENAME_RETRIES` = 65 times, about 3 s, because Windows refuses to replace a file another program has open; then it throws the original error), per-run write queue. **Live progress of a running step is memory-only** (`live` map, set by `applyStage` when a step becomes running and cleared when it is done/failed, after the files are written): `setProgress` never touches a file, `getRun`/`listRuns` fill it in, and `run.json` on disk never has `progress`. Do not poll the run files from the page while a step runs — on Windows the reads block the saves. Finishing a step resets every later step (state and file), except that redoing the speakers keeps `units.json` (the unit step only becomes pending; `refreshUnitsStage` decides). |
| `src/lib/server/youtube.ts`, `src/lib/shared/youtube.ts` | `parseVideoId` only (the server file re-exports the shared one, which the home form also uses). Captions are no longer fetched. |
| `src/lib/server/ytdlp.ts` | Self-managed yt-dlp binary (downloaded to `~/.cache/debate-analyzer/bin/` on first use; `YT_DLP_PATH` / `YT_DLP_DIR` override). Audio only. |
| `src/lib/server/innertube.ts` | Shared lazy `youtubei.js` client (video title/description only). |
| `test/` | Vitest. `test/*.test.ts`: server modules and the API (HTTP tests start the built app with `test/helpers/app.ts`). `test/components/`: component tests in jsdom. Fixtures in `test/fixtures/` (`taipei-debate-2026.json`: the cross-examination and media questions of the ETtoday text record of the 2026 Taipei mayoral debate, with five hand-split turns and the role labels as expected turn links; test data only, never app input). Must stay green. |
| `e2e/` | Playwright page tests: `support.ts` (fake OpenRouter for chat and audio, test WAV, YouTube player stub, `startSite`), `old-runs-fixtures.ts` (runs in every old format). Must stay green. |
| `src/lib/shared/segment.ts` | Pure functions shared by browser and Node: speaker detection, turn grouping, `findCueIndex` (time → cue), `applyCorrections` (name fixes on cue text), sentence splitting, pasted transcript parsing, time formatting. `buildSentences(cues, speakers, { version, ends, marks })`: version 1 = punctuation/pause/length (the old builder, used by analyses saved before units existed and in mock mode); version 2 = cut from Jev's per-cue sentence-end probabilities (kept only to rebuild old analyses; `END_P` 0.7, `UNIT_MIN` 40, `UNIT_CAP` 70); version 3 (`CURRENT_UNITS = 3`, `buildUnitsV3`) = end at a strong mark (`。？！` + optional closing quote) or a speaker change, no length cap, no cut at commas, then units under `MIN_UNIT_CHARS` (10) merge into the next unit of the same speaker, else the previous one, never across speakers. Also `parseReference(raw, isName?)`, `hasSentencePunctuation` (at least one of `。？！` per 100 chars), `stripSpeakerLabel(line, isName)` (removes only a known candidate or moderator name before a colon; `buildTranscript` supplies the matcher). A saved analysis stores `units` (missing = 1), and `ends`/`marks` for v2; the browser and `buildItems` rebuild the same units from them, so the fingerprint and ids match. New or restarted analyses are refused (409) for transcripts without sentence punctuation. |
| `src/lib/client/app.svelte.ts` | All page state and actions in one `AppState` (Svelte runes; the old global `S` and its functions, same names: `openRun`, `runSplit`, `editAssignment`, `scheduleSave`/`flushSave`, `syncAnalysis`, `startAnalysis`, …). It only sends commands and reads state: transcription is started (`POST /api/transcript` → 202) and then polled; nothing is stopped when the page closes. A load counter makes answers for a load the page has left be ignored. |
| `src/lib/client/util.ts`, `export.ts` | `api()`, speaker labels and colors (`labeled`, `whoOf`, `PALETTE`), progress text, CSV/JSON export. |
| `src/routes/+layout.svelte` | The slim header (`SiteHeader`) and the whole workspace (`src/lib/components/Workspace.svelte`) so the player and state survive navigation. `/` is the home page (form + run tiles) and closes the open run; `/new?url=` is the new analysis page (no run yet: it calls `app.startNew(url)`, which finds the candidates once; no valid `url` → back to `/`); `/runs/[id]` (`+page.ts` load: `GET /api/runs/<id>`, 404/400 → `+error.svelte`) opens a run and reads `?step=`. |
| `src/lib/components/` | `HomeForm` + `HowSteps` + `RunTiles`/`RunTile` (home, as in the design; `RunTile` is a wrapper with the open button and a delete button `[data-delete-run]` that asks in the tile (`#delete-ask-<id>`, notes for a published run and a running step, Esc cancels) and calls `app.deleteRun`), `SettingsPage` (the `/settings` page: API key cards, model rows with 還原預設, pipeline steppers, threshold slider, 進階, sticky save bar; `app.view === 'settings'`, the run workspace is hidden), `StepBanner` (five steps and state circles; no redo, that is in each step's card; display only), `StepHead` (the top of every step: video title, step name as `h1`, one `.step-card` with the step's lines (`info` snippet), all its buttons (`actions`) and notes, plus the redo confirmation bar), `Workspace` (switch on `app.step`, gate message for a step that cannot be shown yet), `SourceStep` + `CandidateEditor` + `Thumb` (step 1: the new-analysis form, or the saved source; buttons 開始轉錄 / 取消 / 下一步 / 重新轉錄), `AttackDetails` (the matrix detail panel inside `Stats`; data from `src/lib/shared/attacks.ts`), `Composition` (the section filter and the cards of `Stats`, `bind:only`) and `AttackMatrix` (the table of `Stats`, `onCell`), also used by the explore panel, `PolicySummary` (the policy summary: button, progress, per-candidate directions and ideas with timestamps and the cited sentences, out-of-date banner; display only, it reports `onStart`/`onCancel`/`onSeek`; `headless` on step 5, where `SummaryStep` draws the header and buttons 產生結論 / 取消 / 探索 / 重新產生; 探索 sits where 下一步 is in the other steps and opens `/runs/<id>/explore`), `SpeakersStep` (timeline, legend, candidate chips/form, notes, suggestion and confirm bars, and `SectionBand`: one row per turn with its speaker, opening words and a kind select; buttons 開始建議 / 取消 / 下一步 / 重新建議, where 重新建議 and the banner redo only call the turn model again and keep the user's marks) with `Player` (YouTube IFrame API, 250 ms time poll, plain embed fallback), `Transcript` and `TurnMenu`, `UnitsStep` (step 3: counts and estimate, 開始切分 / 取消 / 下一步 / 切分變動的 N 輪 / 全部重新切分, progress, the turns with one row per unit, read-only; it waits while a mark is unknown), `AnalysisPanel` (step 4: 開始分析 (continues after an interruption) / 取消 / 下一步 / 重新分析, downloads and publish in the card (start needs the unit step done), with `Results` rendered below it by `Workspace` once there are labels: `Stats` (with a section filter), `Exchanges` (only the table of answered / implicit / not answered per candidate and section; the chain list was taken out until its display is designed) and `SentenceList` (the unit list); `SummaryStep` is step 5), `Badge`; `explore/` is the full-screen explore page (`/runs/<id>/explore`, `app.view === 'explore'`: the layout drops the header and the workspace; `app.openRun(id, g, { view: 'explore' })`): `ExplorePage` (top bar, the mode and one selection (chain, idea or attack cell) that a mode change clears; `lit`, the line pairs (chain: unit → parent, attack: reply → attack, idea: none) and the mini-map marks come from it; measuring units in world coordinates after layout, on `document.fonts.ready` and on resize, the SVG line layer with wide hit paths, the hover card), the video of the run in the 影片 tab (`Player` and the 跟隨 button; `play(id)` seeks on a double click (`onPlay`: `ondblclick` of the article units and of the panel lists; a single click keeps its action, a `mousedown` with `detail > 1` is prevented so no text is selected), never from ‹ ›, tabs, cells or ideas; `playingId` = `unitAt(sentences, player time)` from `shared/explore.ts`, marked `.playing` in the article and on the mini-map; `follow` (跟隨) moves the canvas when `playingId` changes and the unit is out of view, and is turned off by `ExploreCanvas` `onUserMove`, zoom, 全部顯示, the mini-map and `goToUnit`, and on by `play` and the button; folding the panel calls `player.pause()`; no video id → no video area; player API fails → plain embed and `#video-no-sync`), `ExploreCanvas` (pan by drag or wheel, zoom by Ctrl/⌘ + wheel or pinch around the pointer, `animateTo`, `will-change` only while moving), moves to a unit (`goToUnit` and 跟隨) use `centerColumn` from `shared/explore.ts`: the column is zoomed to fit between the panel and the mini-map (72 px margin on both sides for the reply lines) and centred, the unit at mid-height; `ExploreArticle` (the only content of the canvas; each unit is a block on its own line, `width: fit-content`; no `title`; `onHover` / `onLeave` on pointer enter and leave for mouse and pen) with the unit card `#unit-card` in `ExplorePage` (after 1000 ms on a unit with a label: speaker, time, 類別 and 主題 with the model's confidence from `unitCard` in `shared/explore.ts` (model value from `app.labels`, user value from `app.overrides` / `app.edits`, a 「使用者改過，模型：…」 line when changed); `position: fixed` below the unit's first line box or above it, right of the open panel, `pointer-events: none`; closed on leave, on any change of `view` and on a tab change), `ExplorePanel` (floating, translucent panel at the top left: tabs 發言組成 / 回應鏈 / 攻擊 / 結論 and, only with a `video` snippet, 影片 (the snippet stays mounted and is hidden, not removed, in the other tabs and when folded, so the video keeps playing), opens on 發言組成, folds to its header; while it is open, moving to a unit centres the article in the space to its right) with the mode bodies `Composition` (`filter={false}`, its section is stepped by a `Switcher` in `ExplorePage`), `ChainMode` (one chain at a time with ‹ ›, the `Exchanges` table as one more step of the loop; keeps its counter when folded), `AttackMode` (the `AttackMatrix`, then one attack of the cell at a time with its replies) and `ConclusionMode` (candidate and direction `Switcher` rows, the ideas, the source units of the selected idea; cancel goes back to the ideas and leaves the canvas where it is); `Switcher` is the one 「‹ title ›」 row (buttons at the edges, title in the middle, ids `#<id>-prev/-next/-title`) that every stepped part of the panel uses, and every step loops; the back and cancel buttons are in the panel body, `ExploreMinimap`; read-only. **Result components (`Transcript`, `Stats`, `SentenceList`) take data as props and an `editable` flag; they never call the API**: actions come back through callbacks. With `editable = false` they render no menu, no draggable/removable banners and no override selects (the later public read-only site uses them so). |
| `src/lib/styles/app.css` | The stylesheet (global; light/dark via CSS variables; low-contrast Apple-like tokens; `test/style-contrast.test.ts` checks the token pairs). |
| `src/lib/server/speakers.ts` | Candidate discovery by LLM (`identifyCandidates`, OpenRouter plain `fetch`, retry/backoff, `modelName()` = `OPENROUTER_MODEL`, default `anthropic/claude-haiku-5.5`, the one text model for candidate discovery, the turn model and the policy summary): `validateCandidates`, `stripHonorific`; and the speaker marks: `validateMarks` (accepts `unknown: true` only with `suggested`), `mergeSuggestedMarks`. The description's time schedule no longer makes suggestions; the description is context for the turn model. The pure conversions (`speakersFromMarks`, `segmentsFromMarks`, `marksFromSpeakers`, `trimmedFlags`, `trimmedSeconds`) live in `src/lib/shared/segment.ts` and are re-exported here. There is no LLM speaker split or name correction any more. |
| `src/lib/server/videometa.ts` | Video title + description via the shared `youtubei.js` client, 10-minute in-memory cache. |
| `static/sample.json` | Fictional 3-candidate debate (short cues, a full stop at each sentence end) with its own speakers. |
| `scripts/make-sample.js` | Generates the sample (with its `speakers`, so it needs no API key) and `scripts/sample-truth.json` (true speaker per cue). |

## Data flow and shapes

```
YouTube URL (+ optional reference transcript)
  → POST /api/candidates {url} → candidates[], moderator (title/description only; the user edits them)
  → POST /api/transcript {url, reference?, candidates, moderator, runId?} → 202 {runId, run}; a server job (src/lib/server/transcription.ts) does audio → cloud ASR → merge with the reference,
       saves transcript.json, reference.txt and source.confirmed; the page goes to /runs/<id> and polls GET /api/runs/:id/progress (stage 'transcript': ytdlp | audio | chunks | align);
       POST /api/runs/:id/transcript/cancel stops it (no further chunk request, step failed "已取消"). Closing the page does not stop it
  → POST /api/speakers (cues, videoId) → candidates[], marks[] (suggested by the turn model from the voices of the transcript), sections (its kinds), speakers[], segments[]
       (LLM calls: find the candidates from title/description, else the transcript opening; no key or nobody found →
        the step still completes with no candidates and a `warning`; then the turn model names every voice turn)
  → the user edits the marks (the candidates are edited and found again on the card in step 1) → PUT /api/runs/:id/speakers { candidates, marks, sections? }
       (sections: the turn model suggests the kinds and the user changes them in `SectionBand`, one row per turn, no splitting; saved in speakers.json, validated with `validateSections`; changing a kind counts as a speaker change)
       (server validates, derives speakers/segments, completes the step = resets the analysis unless the turns are unchanged);
       POST /api/runs/:id/speakers/suggest asks the turn model again (the user's own marks and kinds are kept); POST /api/runs/:id/speakers/cancel stops a running suggestion (src/lib/server/speaker-jobs.ts) and nothing is saved; a closed page does not stop it,
       POST /api/runs/:id/speakers/rediscover (the 再找一次 button on the candidate card of step 1, e.g. after setting the OpenRouter key later) refetches the description, runs discovery again and MERGES: candidates already in the run and the user's own marks are kept, found names are added, suggested marks are recomputed; 409 without a key (read at startup, so restart after editing .env) / while an analysis runs, 403 for the sample, 502 when nothing is found; any failure leaves the run untouched;
  → applyCorrections(rawCues, corrections), markTrimmed(cues, segments) → cues   (browser; nothing is deleted)
  → POST /api/runs/:id/units {mode: 'changed' (default, only the turns without units) | 'all' (discard and cut every turn)} → 202 (the unit step; refused while a mark is unknown) → units.json
  → POST /api/runs/:id/analysis → 202 (refused unless every turn has units; groups come from units.json), then a server-side background job (src/lib/server/analysis.ts):
       (units v4) the punctuation in the cues gives the starting sentences (v3); one OpenRouter request per turn groups them into units
       (one move each), saved as `groups` + `split` before classifying (continue never splits again; no key/mock → one unit per sentence),
       rebuild units from the run's saved files (trimmed cues become speaker 'trimmed' and are not classified),
       classify in batches of 20 (analysis.json saved after every batch, complete:false),
       link every defense to an attack; then (v4 only) pass 3 `replies` (each candidate unit → its parent unit or null),
       pass 4 `judgments` (question unit × replying candidate → answered / non-reply type), pass 5 `followUps`;
       each pass saved after every batch and resumed on continue; save complete:true and mark the step done
  → (only when the user presses 「產生政見摘要」, analysis done) POST /api/runs/:id/summary {mode?} → 202, a server job (src/lib/server/summary-job.ts, step 'summary'):
       per candidate: own policy sentences (shared/policy.ts) → one OpenRouter request → ≤3 directions, each with ideas that cite sentence ids → saved in summary.json after each candidate;
       progress {phase:'summary', done, total} on GET /api/runs/:id/progress; POST /api/runs/:id/summary/cancel stops it; the analysis is never touched
  → while it runs the browser polls GET /api/runs/:id/progress every 1.5 s (memory only, no file reads); when that says `running: false` it loads GET /api/runs/:id once and renders stats   (it never writes labels)
```

```js
cue       = { start, end, text }                 // seconds
speakers  = ['mod', 'c1', 'c1', 'c2', 'other', ...]  // same length and index as cues; 'mod' = host, 'other' = non-debate content
candidate = { id: 'c3', number: 2 /* or null */, name: '陳美玲', label: '2號 陳美玲', short: '2', color }  // found by the server, never typed
segment   = { state, speaker: 'host'|'candidate_K'|'other', from, to, time:{start,end}, trimmed, reason, note }  // from /api/speakers
cue.trimmed / cue.trimReason                    // set by markTrimmed(); cue.orig keeps the text before a name fix
sentence  = { id: 's12', idx: 12, speaker: 'c1', start, end, text, cue, display? }  // a "unit": one or more cues of one speaker; cue = index of its first cue; display (units v2 with marks) = text with Jev's predicted punctuation, for the screen only. In v4 a unit is one move (a question with its facets, a claim, an answer) and may span several sentences or be part of one
label     = { id, function, functionConfidence, functionProbs, topic, topicConfidence,
              target, targetConfidence, defenseType, defenseConfidence,
              speechAct? /*question|assertion|other; missing before v4*/, speechActConfidence? }   // old files may still carry hasEvidence/isPromise: never read
links     = Map(defenseSentenceId → attackSentenceId)
analysis.json (v4) also: units: 4, groups: number[] (unit start cues), split: { turns, fallback, model },
          replies: [unitId, parentId|null][], judgments: ['s3:c2', { answered, nonReply, confidence }][], followUps: [unitId, { kind, confidence }][]
speakers.json also: sections?: [{ from, to, kind: 'statement'|'question'|'cross' }]   // gaps = unclassified turns; none = all unclassified; the analysis reads unclassified as statement
speakers.json marks: { cue, speaker, suggested?, unknown? }   // unknown: suggested from a voice change but the turn model did not name it; speaker 'other' until the user chooses; holds back the unit step
transcript.json also: voices?: [{ piece, voice, start, end, text }]   // speaker diarization of the cloud transcription; voice is valid only inside its piece
units.json: { model, turns: [{ speaker, from, to, starts, fallback }] }   // the unit step; entries of changed turns are left in the file and not used
```

Candidate ids (`c1`, `c2`, …) come from the server in the order the candidates are found (title/description order, else order of introduction); `candidate_K` in a segment is the K-th of them. A candidate's number is optional: without it the badge shows the speaking order.

- Candidate numbers (號次): `src/lib/shared/candidates.ts` (`nextNumber`, `fillNumbers`, `moveCandidate`) fills empty numbers with the smallest free one (on discovery and on add) and, when a row is dragged, hands the same set of numbers out again in the new order. `CandidateEditor` (new page) and `SavedCandidates` (step 1 of a saved run: editable when no transcription runs, saved through `editAssignment` so it asks first when an analysis exists; locked during the transcription and for the sample) share the `RowDrag` helper (`src/lib/client/rowdrag.svelte.ts`: native drag by the number circle, Up/Down keys on the circle).

### Publishing and the public site

- The sentence classification page has a publish control (`PublishControl.svelte`, shown only when the analysis is done). `GET|POST|DELETE /api/runs/:id/publish` → state `none|current|changed` (compares a content hash), publish, unpublish (400 bad id, 404 no run, 409 analysis not done). `src/lib/server/publish.ts` writes `examples/<id>.json` and `examples/index.json` (newest first; `EXAMPLES_DIR` moves the folder; commit it, it is not git-ignored).
- The bundle (`buildBundle` in `src/lib/shared/publish.ts`, version 2) holds title, video id, duration, candidates, units, effective categories (manual fixes applied), topic, target, defense type, speech act, parent (`repliesTo`) and follow-up per unit, reply links, the policy summary, and for v4 analyses `sections` and `judgments` (`'s3:c2' → { answered, nonReply }`). It never holds the reference transcript, source URL, description, confidences, model names, or the old evidence/promise flags. The public site reads versions 1 and 2 (`src/public/lib/adapt.ts`: version 1 has no exchanges).
- The public site is a separate static SvelteKit build: `vite.public.config.ts` + `scripts/build-public.mjs`, routes in `src/public/routes` (`/` and `/a/<id>`), components in `src/public/components`, output `build-public/` (git-ignored). It reads only `/examples/*.json` and YouTube, shares `app.css`, `Stats`, `AttackDetails` and `Player` with the local app, and does not import `AppState` or call `/api/`.

### Endpoints

- Summary: `POST /api/runs/:id/summary {mode:'restart'|'continue'}` → 202 (400 bad id/mode, 404 no run, 409 analysis not done / a step is running); `POST /api/runs/:id/summary/cancel` → 202 (404 if none running). While a summary runs the analysis start and every speaker save (`PUT /speakers`, `/suggest`, `/rediscover`) answer 409. The result is `summary` in `GET /api/runs/:id`. `summary.json` = `{ model, at, candidates: [{ id, inputIds, truncated?, directions: [{ title, ideas: [{ text, sentenceIds }] }], error? }] }` (`SummaryFile` in `shared/types.ts`); `inputIds` are the sentences the candidate's summary was made from, and the page compares them with `policyInputs` to mark a summary out of date after manual category fixes.

- `GET /api/config` → mode, model, thresholds, label maps.
- `POST /api/candidates {url}` → `{candidates, moderator, warning?}` (title/description only; needs the OpenRouter key).
- `POST /api/transcript {url, reference?, candidates, moderator, runId?}` → `202 {runId, run}` once the URL is valid and the step is marked running (400 for a bad URL, 409 if this run's transcription is running). The work continues on the server; progress via `GET /api/runs/:id/progress`; `POST /api/runs/:id/transcript/cancel` → 202 (404 if nothing runs). No route streams; no server work depends on the connection (`/api/candidates` and `/api/speakers` also finish when the client goes away).
- Runs: `POST /api/runs {source:{kind,url?,videoId?,title?}}`, `GET /api/runs`, `GET /api/runs/:id`, `PUT /api/runs/:id/transcript {title,cues}` (sample; old paste runs), `PUT /api/runs/:id/speakers` (only for `sample` runs; their ready-made speakers), `POST /api/runs/:id/analysis {mode:'restart'|'continue'}` (202; starts the job; 409 if already running, or if `continue` has nothing to continue / the sentences changed), `POST /api/runs/:id/analysis/cancel` (202; 404 if no job), `GET /api/runs/:id/progress` (`{ running, stage, progress }` from memory only; 400 for a malformed id, `running: false` for an unknown one), `PUT /api/runs/:id/overrides {overrides:[[sentenceId,category]]}` (changes only overrides).
  `/api/transcript` creates a run when no `runId` is sent; `/api/transcript` and `/api/speakers` record their own step (running/done/failed, cancel = failed "已取消"). The Jev analysis is a background job independent of any HTTP request or browser: closing the tab never stops it; the explicit cancel route does, and the labels saved so far are kept (step `failed`, `analysis.json` has `complete:false`). Starting a step that is already running, or one whose later step is running, is a 409. Statuses: pending | running | done | failed. Run ids must be UUIDs (400 otherwise, 404 unknown).

## Working with Jev

Jev is not an LLM. It never writes text. It returns typed answers with calibrated probabilities.

- Endpoint: `POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer <key>`,
  body `{model, state, questions}`. Response `{model, answers, usage}`.
- Question types: `noul` (yes/no → `noul` probability), `choice` (→ `choice`, `probabilities`,
  `confidence`), `score` (ordered levels → `score`, `confidence`). `choice` and `score` need `criteria`.
- The question **ID is not sent to the model**. Write the full question in `instructions`.
  Refer to state fields with backticks, e.g. `` `sentence` ``.
- All questions in one request are answered in parallel against the same state. Ask everything
  you might need in one call ("speculative fan-out") rather than chaining calls.
- Jev reads instructions literally. Every `choice` needs an exit option (`other`, `none`,
  `not_defense`). Describe situations in criteria, not degrees.
- Limits: about 32k tokens for state + one question, 64k for the whole request; up to 255 choice
  options. That is why each sentence is sent with only `CONTEXT_BEFORE` preceding and `CONTEXT_AFTER` following sentences, and
  linking offers at most `MAX_LINK_CANDIDATES` earlier attacks.
- Jev cannot count, do arithmetic or compare dates. Do that in code.
- Text inside the state can still steer answers. Candidates saying "我不是在攻擊誰" is a known risk.
- Pin the model (`JEV_MODEL`, default `jev-1.14.0`) so runs stay comparable. `JEV_ENDPOINT` can
  point at any API that accepts the same request format.
- Price is $0.042 per million input tokens, output free. A two-hour debate costs well under US$0.10.

To add a new per-sentence attribute: add a question in `buildClassifyQuestions()`, map its answer
in `classify()` in `src/lib/server/jev.ts`, add a mock value in `src/lib/server/mock.ts`, then use it in the result components (`Stats`, `SentenceList`) and the export.

## Speakers (`src/lib/server/speakers.ts`, `src/lib/shared/segment.ts`)

One LLM call, through `chat()` (OpenRouter, plain `fetch`): `identifyCandidates({ meta, cues })`. Tier 1 gets
only the title and description; tier 2 (tier 1 found nobody, or there is no description, e.g. pasted text)
also gets the first ~8 minutes of the transcript. `validateCandidates` keeps a name only if (after
`stripHonorific`) it occurs literally in the text that was read, de-duplicates, caps at 12, and keeps a
ballot number only if the text says "N號". It throws a 502 when nobody is found; `POST /api/speakers`
catches that (and any other `SpeakerError`) and completes with no candidates plus a `warning`.

The speakers themselves are the user's **marks**: `[{ cue, speaker, suggested? }]`, sorted, one per cue
at most; `speaker` is `mod`, `other`, `skip` or a candidate id; before the first mark everything is the
host. `speakersFromMarks` gives each cue's speaker (`skip` → `other`), `segmentsFromMarks` the turns
(`state`, `host`/`candidate_K`/`other`, `from`, `to`, `time` from the cues, `trimmed` + reason
"使用者標記略過" for skip). `marksFromSpeakers(speakers, trimmedFlags(segments, n))` converts an older
run saved by the removed LLM split (its `corrections` stay in the file and keep being applied).
`mergeCandidates(existing, found)` (match by name, keep existing, new ids = first unused `c<k>`, cap 12) and `mergeSuggestedMarks({ saved, suggestions, cues })` are shared by `/speakers/suggest` and `/speakers/rediscover`; both, like the first suggestions, use `suggestTurns` (the turn model on the voices) and pass its kinds to `assignment`, which fills only turns with no kind. `speakers.json` for a manual run: `{ manual: true, tier, candidates, moderator,
marks, segments, speakers, corrections, trimmedSeconds, usedMeta, meta: { title, description ≤10,000 chars } }`.

Skipping is a flag, not a deletion: skipped cues stay in `app.cues` (flag `trimmed`), are shown dimmed, and
are excluded from analysis via `analysisSpeakers()`. The candidate names the user confirmed before transcription are reused by `POST /api/speakers` (no second discovery; confirmed but empty means tier 2 only).

## Front-end conventions

- State lives in `app` (`src/lib/client/app.svelte.ts`); components read it and call its methods. Svelte escapes all text; never use `{@html}` with user or model text.
- **The page only sends commands and reads state.** Long work (transcription, analysis) is a server job: start it, poll `GET /api/runs/:id/progress` (memory only), load the run when it stops running, cancel through the cancel route. Never tie server work to a connection.
- Every run has an address: opening a run is `goto('/runs/<id>')`; a new run (sample or transcription) moves to its address as soon as the server gives its id. `openRun(id, data)` rebuilds the state from the loaded files with no model/network call; the open step is `app.step` (`?step=`, else the first step that is not `done`, else the last step, the policy summary; the old `?step=results` reads as `analysis`); `app.steps` (`stepStates` in `util.ts`) feeds both the banner and the home tiles; times in the results (no video there) call `app.seek` → `app.openAt`, which opens the speakers and sections step and seeks the video there (`pendingSeek`); the banner's redo goes through `app.askRedo` (confirmation for later done steps, the video source and speakers and sections).
- Speakers are edited by the user: `app.turnMarks` is the source of truth; `applyTurnMarks()` derives `speakers`, `segments` and `cues` (explicitly, so old runs keep their saved speakers until the first edit). Changing the assignment of a run with an analysis asks first (`#edit-confirm`) and discards the analysis. Saves are debounced (speakers 600 ms, overrides 500 ms); `flushSave()` before actions that need the saved state.
- Manual category overrides live in `app.overrides` and feed all stats through `eff(id)`. Overrides do **not** re-run linking.
- Manual detail edits live in `app.edits` (`analysis.json` `edits`: `{ [unitId]: { topic?, target?, defenseType?, speechAct?, repliesTo? /*unit id or 'none'*/, followUp? }, ['s3:c2']: { answered?, nonReply? } }`, only the fields that differ from the model; an old `hasEvidence` key is dropped when read, not refused). `src/lib/shared/label-edits.ts` has `withEdits` (the effective labels: the page's `app.viewLabels`, the summary job and the bundle all use it), `effParent` / `effFollowUp` / `effJudgment`, `trimEdit` / `trimJudgment` and `parseEdits` (the validator of `PUT /api/runs/:id/overrides {overrides?, edits?}`; the route also checks that a parent is an earlier unit by another speaker). `SentenceList` (the unit list) shows a detail column that depends on the effective category (acclaim → topic, attack → target, defense → defense method, other → none) and a speech-act column, all editable; `Exchanges` (results and the public page) shows only the counts table; there is no page control for parents, judgments or follow-ups for now (the API and saved corrections stay); `Stats` has a section filter; the model's labels are never changed.
- Video sync: `Player` reports the time every 250 ms; `findCueIndex` gives the current line; `Transcript` scrolls it into view while following, and a user wheel/touch/scrollbar drag stops following until "跟隨播放".
- Colors are CSS variables in `src/lib/styles/app.css` with dark-mode values. Category colors: acclaim teal,
  attack red, defense amber, other grey.
- **Political neutrality**: candidate colors are deliberately not Taiwanese party colors
  (no DPP green, KMT blue, TPP white/teal). Keep it that way. Copy must not favor any candidate.
- Copy style: plain Traditional Chinese, sentence-length labels, buttons say what they do
  (「開始轉錄」「開始分析」), errors say what went wrong and what to do.

## Known gaps and untested parts

- The real Jev call path and the YouTube fetch path were written against documentation but were
  **never run** in the original build environment (no network access to those hosts). The first
  real run may surface field-name or caption-format issues. Check the server console.
- Transcription errors degrade classification and nothing is corrected afterwards. Model comparisons and measurements are in `experiment.md`.
- The macOS paths (yt-dlp/ffmpeg download and run) have not been run by the maintainer.
- The page phase was compared with the old page on the same data (`openspec/changes/archive/*rewrite-in-sveltekit/compare-old-app.md`).

## Roadmap the owner has discussed

1. (policy part done) The policy summary of each candidate is the fifth step (`summary`). Still open: a summary of the criticisms each candidate received and their responses (grouped by candidate × category). Jev cannot write this.
2. (done) Cloud transcription with punctuation-based sentence units.
3. Comparing the same candidate across multiple debates (from exported JSON).
4. Possibly making it public. If so: publish the classification criteria and a human-checked
   accuracy sample, because political tools get accused of bias.

## Before you finish a change

- `npm run check`, `npm test` and `npm run test:e2e` pass.
- `npm run build && npm start`, load 範例資料, run 開始分析 in mock mode, and confirm results render with no
  console errors.
- If you changed questions or thresholds, note it in the README and keep `src/lib/server/questions.ts` the
  single source of truth.
