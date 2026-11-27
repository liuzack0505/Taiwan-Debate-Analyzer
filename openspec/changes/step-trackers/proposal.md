## Why

`AppState` (`src/lib/client/app.svelte.ts`, 1,322 lines) keeps four copies of one loop:

- `#watchTranscript`, `syncUnits`, `syncAnalysis` and `syncSummary` each ask for the in-memory progress, poll while the step runs, and then load the full run and apply the result.
- Each copy has its own running / progress / error fields and its own poll handle: 12 fields and 8 start/cancel methods in all, read more than 50 times across 9 components.
- The status lives in two places (`currentRun.stages` and the flags), so components check both, and the "another step is running" check is written by hand in 5 places.
- No unit test covers the polling.

## What Changes

- **One tracker module.** `src/lib/client/step-job.svelte.ts` runs the polling loop for any step. AppState creates one tracker per step: `app.jobs.transcript`, `.units`, `.analysis` and `.summary`. Each tracker has `running`, `progress`, `progressText`, `error`, `watch(runId)`, `cancel()` and, for units, analysis and summary, `start(body)`. The tracker's `running` is the only running flag the components read, and the tracker keeps the step's local status in step with it.
- **Transcription uses the same tracker.** It watches a run that is not open yet, checks the load token instead of the open run, and opens the run when it is done. Starting a transcription still creates the run in `app.transcribe(body)`.
- **One "busy" check.** `app.busy` gives the label of the step that runs (including speaker suggestions), or null. It replaces the 5 hand-written checks.
- **One progress component.** `StepProgress` (progress text or bar, plus the cancel button) is used by the source, unit, analysis and summary steps. The start buttons stay in each step.
- **Dead code removed.**
  - `PolicySummary`'s own controls (start/retry/cancel buttons, progress, error line and their 7 props), which no page shows;
  - the never-read `scrollToResults` field;
  - the 12 per-step fields and the 8 start/cancel/sync methods.
- **One poll interval.** Every step polls every 1 second; analysis and summary polled every 1.5 seconds before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor: users see the same pages, buttons and texts. The only visible difference is that analysis and summary progress refreshes every 1 second instead of every 1.5 seconds; no spec states the interval. The change sets `skip_specs: true`.

## Impact

- **Code:**
  - new `src/lib/client/step-job.svelte.ts` and `src/lib/components/StepProgress.svelte`;
  - changed `src/lib/client/app.svelte.ts`;
  - changed components `SourceStep`, `SpeakersStep`, `UnitsStep`, `AnalysisPanel`, `Results`, `PointsTab`, `SummaryStep`, `PolicySummary`, `StepHead` (if it reads job state).
- **Tests:**
  - new `test/components/step-job.test.ts` (fake timers, fake `api`);
  - updated `test/components/step-heads.test.ts`, `app-steps.test.ts`, `policy-summary.test.ts` and any test that sets the old fields;
  - the e2e tests must stay green unchanged.
- **Docs:** `AGENT.md` (file map, the 1-second polling).
