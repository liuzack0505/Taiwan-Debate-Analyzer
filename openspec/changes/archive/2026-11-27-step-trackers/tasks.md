## 1. The tracker

- [x] 1.1 Create `src/lib/client/step-job.svelte.ts` (`StepJob`, design decision 1) with `api` injected and a 1000 ms `setTimeout` chain. Verify with new `test/components/step-job.test.ts` (fake timers, fake `api`):
  - while the progress reports the step running, `running` is true, `progressText` comes from `describe`, and `setStage('running')` is called;
  - the gap (`running` on disk, nothing in memory) keeps polling;
  - when done, `onDone` gets the run, `running` is false, and polling stops;
  - a failed stage sets `error`;
  - `isCurrent` false stops with no change;
  - `stop()` stops;
  - `start` runs `before` → POST → `after` → watch, in that order, and a failed POST sets `error` and does not poll;
  - `cancel()` POSTs the cancel and sets `error` on failure.

## 2. Move each step onto a tracker

- [x] 2.1 Units: `app.jobs.units` (`onDone` sets `unitsFile`); `UnitsStep` reads it. Remove `unitsRunning`, `unitsProgress`, `unitsError`, `syncUnits`, `stopUnitsPoll`, `startUnits` and `cancelUnits`. Verify that the unit component tests pass with `app.jobs.units`.
- [x] 2.2 Analysis: `app.jobs.analysis` (`describe` = the old `showAnalysisProgress` texts; `before`/`after` = flushSave, resetAnalysis/showResults/forgetAfter on restart, clearing links and points on exchanges, `stale = false`; `onDone` = applyAnalysis + showResults + 「分析中斷：…」). `AnalysisPanel`, `Results` and `PointsTab` read it. Remove the old analysis fields and methods and `scrollToResults`. Verify that `step-heads`, `app-steps` and the results component tests pass.
- [x] 2.3 Summary: `app.jobs.summary` (`before` = stepPick, flushSave, flushOverrides; `after` = `summary = null` on restart; `onDone` sets `summary`). `SummaryStep` reads it. Remove the old summary fields and methods. Verify the summary component tests.
- [x] 2.4 Transcript: `app.jobs.transcript` (`isCurrent` = the load token; `onDone` = the status message on failure, or `openRun(id, g, { watched: true })`). `app.transcribe` calls `jobs.transcript.watch`. `SourceStep` reads it. Remove `transcribing`, `#watchTranscript`, `#transcriptPoll` and `cancelTranscription`. Verify the source component tests.
- [x] 2.5 `openRun` and `#stopPolls` use the trackers (watch a running stage, set the error of a failed one, stop all). Verify that reopening a run whose units, analysis or summary runs shows its progress, in the existing component tests or a new one.

## 3. Busy, shared UI, removals

- [x] 3.1 Add the derived `app.busy` (design decision 3) and replace the 5 hand-written checks with it. Verify with a component test: while units run, a speaker save says 「「切分單位」進行中，請先取消」 and sends nothing.
- [x] 3.2 Add `StepProgress` (progress text or bar, cancel, `ids`) and use it in `UnitsStep`, `AnalysisPanel` and `SummaryStep`. `SourceStep` reads the tracker directly, because its text and its cancel button sit in different parts of the card (design 4b). Verify that the element ids the e2e tests use are unchanged.
- [x] 3.3 Remove `PolicySummary`'s controls and their props, and update `SummaryStep` and `test/components/policy-summary.test.ts` (delete the cases that test the removed buttons). Verify that the public page still shows the title and the results (`public-analysis`/`public` tests).

## 4. Integration and documents

- [x] 4.1 Run `npm run check`, `npm test` and `npm run test:e2e`. Verify that only the two existing failures remain (the `+layout.svelte` check error and the `public-home` card link test), and that all 70 e2e tests pass unchanged.
- [x] 4.2 Update `AGENT.md`: the file map (`step-job.svelte.ts`, `StepProgress`, the AppState groups), the 1-second polling, and remove the removed names. Verify that no line names `syncAnalysis`, `syncUnits`, `syncSummary`, `analyzing`, `unitsRunning`, `summaryRunning`, `transcribing` or `scrollToResults`.

## Workflow follow-up

- The owner reviews. Commit only when asked, on branch `refactor`.
- Archive with `/opsx:archive step-trackers` (no spec sync: `skip_specs`).
