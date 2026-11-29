## Why

`startAnalysis` was one 75-line function that read the run and the settings, decided the groups, the split info, the settings to use, the fingerprint checks and the 409 refusals, could set the unit step back to pending, and started the job. The start rules (mode × saved state) could only be tested through the whole job: a fake Jev server, environment variables and a data folder.

## What Changes

- **New pure `planAnalysis(saved, mode, settings)`** in `server/analysis.ts`. It returns the plan (everything the job needs, and the expected unit count) or throws the refusal (`RunError`, 409).
- **`currentSettings()`** reads the settings page values; the plan gets them as input.
- **The hidden write moves out.** When a restart finds the unit step marked done but incomplete, the plan throws `UnitsNotDone` with `markPending`; `startAnalysis` sets the step back to pending.
- `ANALYSIS_MODES` gets a type, `AnalysisMode`.
- No behaviour change.

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

`server/analysis.ts`, new `test/analysis-plan.test.ts`, `AGENT.md`.
