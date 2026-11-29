## 1. One stage list

- [x] 1.1 Add `src/lib/shared/stages.ts`; `runs.ts`, `client/util.ts` (`redoWarning`) and `app.nextStage` use it.

## 2. Step states from the server

- [x] 2.1 `Catalog` `onStages` hook from `patch` and `loadRuns`; `AppState.applyRun` and `#stagesChanged` (design §3).
- [x] 2.2 `StepJob.onStarted`; the units, analysis and summary jobs apply the start reply.
- [x] 2.3 `Assignment` host: `applyRun` and `clearResults` replace `invalidateFrom`; the speaker save, re-suggest and rediscover apply their reply.
- [x] 2.4 A transcription redo resets the later steps in `prepare` (design §5).

## 3. Tests

- [x] 3.1 `test/components/app-stages.test.ts`: a cancelled units redo keeps the analysis (fails without the change); a start reply and a reset analysis.
- [x] 3.2 `app-saves.test.ts` and `assignment.test.ts` follow the new host.

## 4. Finish

- [x] 4.1 `AGENT.md`.
- [x] 4.2 `npm run check`, all Vitest and all e2e tests pass; the 38 bundles stay the same.
