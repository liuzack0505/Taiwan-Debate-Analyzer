## 1. Types and pure functions

- [x] 1.1 Create `src/lib/shared/saved-run.ts` with the file types (`TranscriptFile`, `SpeakersFile`, `AnalysisSettings`, `UnitSplitInfo`, `AnalysisMeta`, `FailedTurn`, `AnalysisFile`, `StageFiles`, `SavedRun`) as in design §2. Re-export `UnitsFile`. Move `AnalysisSettings` and `FailedTurn` out of `analysis.ts`, and re-export them there.
- [x] 1.2 Add `speakerCues`, the shared `analysedUnits`, `unitsAsAnalysed`, `effectiveLabels` and `analysedRun` (design §3). The module imports only from `src/lib/shared/`.
- [x] 1.3 Move `candidateLabels` to `src/lib/shared/candidates.ts`, and re-export it from `analysis.ts`.
- [x] 1.4 Add `test/helpers/saved-run.ts` with `analysisFile(over?)`, `speakersFile(over?)` and `savedRun(over?)` (valid defaults).
- [x] 1.5 Add `test/saved-run.test.ts`:
  - `speakerCues` marks skipped cues as `'trimmed'`;
  - `effectiveLabels` applies an edit and an override;
  - `analysedRun` gives null for no transcript, a running analysis and `complete: false`, and the run otherwise.

## 2. Server: one rebuild, no cycle

- [x] 2.1 Rebuild `buildItems` on `speakerCues` + `analysedUnits` (same output and fingerprint). Delete `savedBuild` and the old `SpeakersFile` / `BuildInput.speakers` shape (use `SpeakersFile` from the module).
- [x] 2.2 `currentTurns` in `units.ts` uses `speakerCues` + `candidateLabels`. Remove the `analysis.ts` import from `units.ts`.
- [x] 2.3 `summary-job.ts`: use `analysedRun` (same 409 text), `unitsAsAnalysed` and `effectiveLabels` instead of `buildItems` + `withEdits` + the overrides map.
- [x] 2.4 `publish.ts` (`bundleOf`): use `analysedRun` (same 409 text) and `unitsAsAnalysed`. `shared/publish.ts` takes the effective labels from `effectiveLabels`, and the bundle stays byte-identical.
- [x] 2.5 In `test/saved-run.test.ts`, run a mock analysis on a fixture run and check that `unitsAsAnalysed(getRun())` gives the same ids, speakers and texts as the units the job classified.
- [x] 2.6 Add a test that the server modules have no import cycle (walk the imports from `src/lib/server` and `src/lib/shared`).

## 3. Typed reads and writes

- [x] 3.1 `runs.ts`:
  - `getRun(): Promise<SavedRun>`;
  - `updateStageFile<S>` and `completeStage<S>` typed by `StageFiles[S]`;
  - `readStageFile` typed.
  Keep `FullRun` as an alias of `SavedRun` while callers move, then delete it.
- [x] 3.2 `stage-jobs.ts`: make `startJob` / `Job` generic in the stage, so `save` / `finish` take that stage's file.
- [x] 3.3 `analysis.ts`:
  - `body()` returns `AnalysisFile`;
  - stop writing `candidates` and `units`;
  - type the `exchanges`-mode `prepare` save;
  - `startAnalysis` reads `got.analysis` as `AnalysisFile | null`.
- [x] 3.4 `assignment.ts`: `SpeakersData` becomes `SpeakersFile` from the module. Type the override route's merge (`api/runs/[id]/overrides/+server.ts`), plus the speakers, suggest and rediscover routes and `api/speakers`.
- [x] 3.5 Fix every type error that the stricter types expose in `src/` and `test/`, replacing hand-built analysis or speakers objects in tests with the `test/helpers/saved-run.ts` builders. Then `npm run check` must show only the `src/public/routes/+layout.svelte` error that is already on main.

## 4. One speakers shape

- [x] 4.1 The sample route (`api/runs/[id]/speakers/+server.ts`) builds its file with `assignment({ candidates, marks: marksFromSpeakers(...), cues })` and `model: 'sample'`.
- [x] 4.2 `mergeSuggestedMarks` reads `saved.marks` only; delete the `marksFromSpeakers` fallback. If `POST /speakers/suggest` accepts a sample run, refuse it with 403 like `rediscover`.
- [x] 4.3 Test: a sample run's analysis units and fingerprint are the same with the new speakers file as with the old one (`segments: []`), and its speakers file has `marks`.

## 5. The page uses the saved types

- [x] 5.1 `step-job.svelte.ts`: `LoadedRun` becomes `SavedRun`. `app.svelte.ts`: delete the local `FullRun`, and `openRun(id, g: SavedRun)`. The `src/routes/runs/[id]/+page.ts` and `explore/+page.ts` casts use `SavedRun`.
- [x] 5.2 `applyAnalysis(g: SavedRun)`: fill the maps from `g.analysis` and set `sentences = unitsAsAnalysed(g)`. Update the two callers (`openRun` and the analysis job's `onDone`). `currentSentences()` stays only for the pre-analysis estimate.
- [x] 5.3 Page test: loading a saved analysis gives `app.sentences` equal to `unitsAsAnalysed(g)` (ids, speakers, texts), every label id is a unit, and `app.eff` / `app.viewLabels` agree with `effectiveLabels(g.analysis)` for a fixture with an edit and an override.

## 6. Finish

- [x] 6.1 Update `AGENT.md`:
  - the file map: `shared/saved-run.ts`, `candidateLabels` in `shared/candidates.ts`, `savedBuild` gone;
  - the saved-file shapes: `analysis.json` without `candidates` / `units`, and one `speakers.json` shape that includes the sample.
- [x] 6.2 Run `npm run check`, all Vitest and all e2e tests. Only the two failures already on main may remain (the `+layout.svelte` check error and the `public-home.test.ts` card link test).
- [x] 6.3 Rebuild every saved run's bundle with the scratchpad snapshot script, and check that all bundles and fingerprints equal the snapshot taken before the change.
