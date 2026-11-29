## Why

Seven places ran work at the same time, each with its own pool: units, summary, exchanges, recheck, Jev classify, turn names and cloud ASR. The exchanges and recheck pools were exact copies ("first item alone, then the rest, stop all on the first failure"). The others had different failure rules:

- **Cloud ASR (bug):** when one chunk failed, the other workers kept sending the remaining paid chunks. `startJob` does not abort the job's signal when the work fails, and it removes the job, so cancel and delete could not stop them.
- **Units, Jev classify:** a failure rejected at once while the other items kept running.
- **Units, summary:** a hand-made `reset` flag stopped the others when the step was reset.

The rules could only be tested by slowing whole jobs (`ANALYSIS_BATCH_DELAY_MS`).

## What Changes

- **New `src/lib/server/pool.ts`:** `pool(items, { concurrency, warmFirst?, signal? }, fn)`. The first error aborts the items in progress (each item gets a signal), starts nothing new, waits for all to end, then is thrown. An outer abort does the same.
- **All seven callers use it** and give only the work for one item. `JobStopped` replaces the `reset` flags. `mapPool` is removed from `jev.ts`.
- **Bug fix:** a failed cloud ASR chunk stops the other chunks.

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
(none: skip_specs)

## Impact

`server/pool.ts` (new), `units.ts`, `summary-job.ts`, `analysis.ts`, `recheck.ts`, `jev.ts`, `turn-names.ts`, `cloud-asr.ts`, `AGENT.md`. No user-visible change apart from the bug fix.
