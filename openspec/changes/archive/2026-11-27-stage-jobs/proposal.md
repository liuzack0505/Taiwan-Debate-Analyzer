## Why

The rule "which step can change while another step runs" is written by hand in at least six places, and the copies differ. Because of this, two paths can damage a run. Both were found by reading the code; neither has been reproduced.

1. A speaker save or a speaker suggestion while the analysis runs resets the analysis and deletes its result. The running job then writes its result again and marks the analysis done, but from the old speakers.
2. An analysis that continues, or that does only the reply passes, can start while the units are still being split. When the unit step finishes, it resets that analysis.

Each background step also has its own copy of the same start / cancel / progress / fail logic. Only the browser guards stop the two paths above.

## What Changes

- A run has at most one running step. While a step runs, the server refuses with 409 any request that starts, finishes or saves another step of that run. The message names the running step. User corrections of labels are not step changes and are still accepted while the analysis runs.
- The server enforces this rule in one place, inside the per-run write lock. The hand-written checks in the speaker save, the unit step and the speaker routes are removed.
- One stage job module runs the background work of every step: transcription, unit splitting, analysis and policy summary. Speaker suggestions stay inside their request but use the same job registry. The module owns the start order, the cancel, the in-memory progress, the "write only while this step runs" guard and the failed or done result.
- A job can write to its run only through the module, so a step that was reset can no longer get a result written back.
- What the user sees does not change, except the new 409 answers. The cancel message of the analysis keeps its counts (已取消（已標記 x / 預期 y 句）).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `analysis-runs`: "One analysis at a time per run" becomes "One running step per run". The server refuses to start, finish or save any step of a run while another step of that run runs, not only a second start of the same step.

## Impact

- New: `src/lib/server/stage-jobs.ts`.
- Changed: `src/lib/server/runs.ts` (the rule inside the lock; the live progress and the "while running" writes move out), `state.ts` (one registry in place of five job maps), `transcription.ts`, `units.ts`, `analysis.ts`, `summary-job.ts`, `assignment.ts`, the progress route, the speaker routes (`api/speakers`, `speakers/suggest`, `speakers/rediscover`, `runs/[id]/speakers`).
- Removed: `src/lib/server/speaker-jobs.ts`.
- Not changed: the client (`app.svelte.ts` keeps its guards), the worker pools, the four analysis passes.
- Tests: new `test/stage-jobs.test.ts` and a test of the one-running-step rule. Lifecycle-only cases are removed from `units-job`, `summary-job`, `analysis*` and `transcript-server` tests. The e2e tests must stay green.
