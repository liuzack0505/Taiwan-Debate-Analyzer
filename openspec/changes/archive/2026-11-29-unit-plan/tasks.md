## 1. The plan

- [x] 1.1 Add `unitsMinChars` and `unitPlan` to `src/lib/shared/units.ts` (design §1, §2) and `test/unit-plan.test.ts`.

## 2. Callers

- [x] 2.1 Server: `startUnits`, `refreshUnitsStage` and `startAnalysis` (restart) use the plan; remove `currentTurns`.
- [x] 2.2 Page: `app.unitPlan`; remove `unitTurns`, `unitsHave`, `unitMinChars`, `unitOpts` and `currentSentences`; `analyzeInfo` and `analysisExpected` use the plan (design §3).
- [x] 2.3 `UnitsStep` reads `app.unitPlan` and stops calling `buildSentences`.
- [x] 2.4 Add a test that the analysis card counts units, not sentences.

## 3. Finish

- [x] 3.1 AGENT.md: mention the plan where units are described.
- [x] 3.2 `npm run check`, all Vitest and all e2e tests: only the two failures already on main may remain; the 38 bundles stay the same.
