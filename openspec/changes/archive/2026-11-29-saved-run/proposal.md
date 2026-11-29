## Why

A run is five saved files (`transcript`, `speakers`, `units`, `analysis`, `summary`), but no code knows their shapes:

- **Untyped copies.** The server's `FullRun` (`src/lib/server/runs.ts:195`) types all five files as `any`. The page has its own `FullRun` (`app.svelte.ts:47`, also `any`), `LoadedRun` (`step-job.svelte.ts:11`) and `applyAnalysis(a: any)`.
- **`analysis.json` has no type.** Three paths write it: the analysis job's `body()`, the override route and the job's `prepare` in `exchanges` mode. Five places read it, each with its own subset of fields.
- **`speakers.json` has three shapes:** `SpeakersFile` (`analysis.ts`), `SpeakersData` (`assignment.ts`) and the sample route's literal, which has no `marks`. That is why `mergeSuggestedMarks` needs a fallback.
- **The rebuild of the analysed units is repeated.** The server rebuilds them in `buildItems`, called from the analysis job, `startAnalysis`, `summary-job.ts` and `publish.ts`. `units.ts` calls `buildItems` only to get the cues and speakers, which creates the only import cycle in `src/lib` (`analysis.ts ⇄ units.ts`). The page rebuilds the same units separately from its live state (`currentSentences`).

Unit ids are positions (`s${idx}`), so every label, override, link, point and summary citation relies on these rebuilds giving the same units. Nothing checks that today. This change also gives candidates 5 (one analysis view) and 6 (split AppState) the types they take as input.

## What Changes

- **New pure module `src/lib/shared/saved-run.ts`**, used by both the server and the page. It does no file reads or writes. It contains:
  - the types of the five files and `SavedRun`;
  - `speakerCues(transcript, speakers)`: the cues with the skip marks, and each cue's speaker with skipped cues as `'trimmed'`;
  - `unitsAsAnalysed(saved)`: the units of a saved analysis. This is the one place unit ids come from;
  - `effectiveLabels(analysis)`: the labels with the user's edits, and the effective category of a unit;
  - `analysedRun(saved)`: a run with a finished, complete analysis, or null.
- **`runs.ts` stays the only file reader and writer.**
  - `getRun()` returns `SavedRun`.
  - `updateStageFile` takes a callback typed for that stage's file.
  - A stage job's `save` / `finish` are typed the same way.
- **The server uses the module.**
  - `buildItems` (classification items, context, fingerprint) is built on `speakerCues` and `unitsAsAnalysed`.
  - `currentTurns` in `units.ts` uses `speakerCues`, so `units.ts` no longer imports `analysis.ts`.
  - `summary-job.ts` and `publish.ts` use `analysedRun`, `unitsAsAnalysed` and `effectiveLabels` instead of their own guard and rebuild.
- **The page uses the module.**
  - `FullRun`, `LoadedRun` and `applyAnalysis` take `SavedRun`.
  - The units of a loaded analysis come from `unitsAsAnalysed(loaded files)`, not from live state.
  - The estimate shown before any analysis still uses the live sentences.
- **One speakers shape.** The sample route writes a full speakers file with marks, built by `assignment`. The no-marks fallback in `mergeSuggestedMarks` is deleted.
- **Unread analysis fields are no longer written:** `candidates` (the job writes it, nothing reads it) and `units: 4`. `meta` and `split` stay. Old files keep the extra keys harmlessly, so no data is migrated.
- **Types only.** Files are not checked at runtime when read; only this app writes them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor: pages, requests, saved results and published bundles stay the same. The only file difference is that new analyses no longer save the two unread fields, and new sample runs save marks. No spec mentions them. The change sets `skip_specs: true`.

## Impact

- **Code:**
  - new `src/lib/shared/saved-run.ts`;
  - changed `src/lib/server/runs.ts`, `stage-jobs.ts`, `analysis.ts`, `units.ts`, `summary-job.ts`, `publish.ts`, `assignment.ts` and `speakers.ts`;
  - changed routes `api/runs/[id]/speakers/+server.ts` and `api/runs/[id]/overrides/+server.ts`;
  - changed page code `src/lib/client/app.svelte.ts`, `step-job.svelte.ts` and `src/routes/runs/[id]/(explore/)+page.ts`;
  - `candidateLabels` moves to `src/lib/shared/candidates.ts`;
  - the `AnalysisSettings` and split types move into the module.
- **Tests:**
  - new `test/saved-run.test.ts`;
  - a new page test that a loaded analysis shows exactly the units it labelled;
  - a new fixture builder `analysisFile()` in `test/helpers/saved-run.ts`, replacing hand-built analysis objects;
  - every existing Vitest and e2e test stays green.
- **Docs:** `AGENT.md` (the file map and the saved-file shapes).
