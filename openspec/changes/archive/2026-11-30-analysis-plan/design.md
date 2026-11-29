## Decisions

1. **The plan is pure.** No file I/O, no settings read, no network: `planAnalysis` takes the saved run, the mode and the current settings (with the settings page's `MIN_UNIT_CHARS`). It uses `unitPlan` from `shared/units.ts` directly instead of `currentPlan`, which reads the setting.
2. **The plan is the job input.** `AnalysisPlan = Omit<JobInput, 'job'> & { expected }`, so `startJob` gets `runJob({ job, ...plan })` and nothing is passed twice.
3. **A refusal that needs a write is a typed error.** `UnitsNotDone(markPending)` extends `RunError`; the caller does the write and throws it again. The plan stays pure, and the answer to the browser is unchanged.
4. **The mode check stays before reading the run** (400 for an unknown mode, as before).

## Tests

`test/analysis-plan.test.ts`: restart (groups, split info, settings with the units' own minChars), restart refusals (no speakers, no punctuation, units not done with and without `markPending`), continue (saved settings, labels, tokens, links; no partial analysis; another fingerprint), exchanges (current models with the saved units and context; no groups; units not classified). The existing job tests stay as they are.
