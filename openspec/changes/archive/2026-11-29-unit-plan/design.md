## Context

`buildSentences` and `splitTurns` are pure and correct. The bugs come from how the callers choose their options. See the proposal.

## Decisions

### 1. The interface

```ts
// shared/units.ts
export function unitsMinChars(file: UnitsFile | null | undefined, setting: number): number;
export interface UnitPlan {
  minChars: number;
  turns: SplitTurn[];
  have: (UnitTurn | undefined)[];
  groups: number[] | null;   // every turn has units → the starts, in order; else null
  complete: boolean;         // turns.length > 0 && groups !== null
  units: Sentence[];         // version 4; an unsplit turn uses its sentence starts
  asked: number;             // turns with more than one cue (sent to the model)
  fallback: number;          // of those, turns split one sentence per unit
}
export function unitPlan(sc: { cues: Cue[]; who: SpeakerId[] }, file: UnitsFile | null | undefined, setting: number): UnitPlan;
```

When the plan is complete, `units` equals the units the analysis classifies (the same groups and `minChars`).

### 2. The `minChars` rule

`file?.turns?.length ? (file.minUnitChars ?? MIN_UNIT_CHARS) : setting`. Callers:

- `startUnits` with `mode: 'all'` passes `file = null`, so it uses the setting and splits every turn;
- `startUnits` (`changed`), `refreshUnitsStage`, `startAnalysis` and the page pass the units file;
- the page's setting is `config.minUnitChars ?? MIN_UNIT_CHARS`.

An analysis that already exists keeps its own `minChars` (`analysis.settings.minUnitChars`, through `unitsAsAnalysed`). The plan is about the units step, not about a saved analysis.

### 3. The page

- `app.unitPlan` is a `$derived` (empty plan when no steps are shown).
- `analyzeInfo` counts `unitPlan.units`: the units that "開始分析" / "重新分析" will classify.
- `analysisExpected()` counts the saved analysis's units when there is one (`results.groups`), otherwise the plan's.

## Risks

- The analysis card shows different numbers than before. That is the fix. e2e tests that assert the old count must be updated.
