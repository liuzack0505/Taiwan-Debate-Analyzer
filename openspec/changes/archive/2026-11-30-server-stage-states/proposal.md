## Why

The step order was written five times (`runs.ts`, `client/util.ts` `STAGES` and `LATER_STAGES`, `app.nextStage`, `app.invalidateFrom`), and the step names twice. The page also guessed which later steps the server had reset: `invalidateFrom(stage)` marked every later step pending as soon as a step started or a speaker edit was made. The guess was sometimes wrong until the next `loadRuns`:

- **Units redo, then cancel (bug):** the page cleared the analysis and marked it pending at the start, but the server resets later steps only when the units finish. After a cancel the server still had the analysis, and the page showed none.
- **Speaker edits:** the page marked the unit step pending, but the server keeps units for unchanged turns (`refreshUnitsStage`).

## What Changes

- **New `src/lib/shared/stages.ts`:** `STAGES`, `STAGE_LABEL`, `laterStages(stage)`, used by the server and the page.
- **The page takes step states from the server.** `applyRun(run)` patches the catalog from every reply that carries the run: step starts (`StepJob.onStarted`), speaker saves, re-suggest, rediscover. `invalidateFrom` is removed.
- **Results follow the server.** The catalog reports state changes (`onStages`), and the page clears the results when the server's analysis turns pending (the summary when only the summary does). The page still clears results at once for its own confirmed actions: a speaker edit, finding speakers again, an analysis restart, a transcription redo.
- **A transcription redo resets the later steps when it starts**, like an analysis restart resets the summary. The redo prompt already tells the user they will be reset, and the banner no longer needs a guess while the transcription runs.

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

`shared/stages.ts` (new), `server/runs.ts`, `server/transcription.ts`, `client/app.svelte.ts`, `client/assignment.svelte.ts`, `client/catalog.svelte.ts`, `client/step-job.svelte.ts`, `client/util.ts`, `AGENT.md`. Visible: a cancelled units redo keeps the analysis on the page; a cancelled transcription redo no longer brings the old speakers back.
