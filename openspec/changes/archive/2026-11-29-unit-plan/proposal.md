## Why

The question "which units does this run have now, built with which short-unit length (`minChars`) and which groups?" is answered in 7 places, each in its own way:

- the server: `startUnits`, `refreshUnitsStage` and the restart branch of `startAnalysis`;
- the page: `AppState.unitOpts`, `unitMinChars`, `unitTurns` and `UnitsStep`.

They use 5 different `minChars` orders of preference. Before an analysis exists, `unitOpts` builds version-3 sentences, while the server classifies version-4 units from `units.json`. So the count and the cost estimate on the analysis card do not match what the analysis will classify (bug: "the analysis step counts sentences, not units").

## What Changes

- **New pure `unitPlan(speakerCues, unitsFile, minSetting)` in `src/lib/shared/units.ts`.** It returns the `minChars`, the turns, the units of each turn, `groups` (or `null` when a turn has no units), `complete`, the version-4 `units` (unsplit turns fall back to their sentences) and the split counts (`asked`, `fallback`).
- **New `unitsMinChars(file, setting)`:** the one `minChars` rule. Units already split keep the value they were split with; otherwise the current setting.
- The server's `startUnits`, `refreshUnitsStage` and `startAnalysis` (restart) use the plan. `currentTurns` is replaced by `currentPlan` (the plan with the current setting, plus cues and speaker names). `results.minChars` goes (nothing reads it any more).
- `AppState` exposes `unitPlan` (a `$derived`), and `unitTurns`, `unitsHave`, `unitMinChars`, `unitOpts` and `currentSentences` go. `UnitsStep` reads the plan and stops calling `buildSentences`.
- The analysis card counts and estimates the plan's units (bug fix, user-visible: the numbers change).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor with one bug fix (`skip_specs: true`).

## Impact

- **Code:** `shared/units.ts`, `server/units.ts`, `server/analysis.ts`, `client/app.svelte.ts`, `components/UnitsStep.svelte`, `components/Results.svelte`, `components/AnalysisPanel.svelte`.
- **Tests:** new `test/unit-plan.test.ts`; `units-step`, `step-heads`, `app-saved-run`, `speakers-marks` and `analysis` tests use the plan.
