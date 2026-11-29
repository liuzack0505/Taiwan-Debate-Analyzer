## 1. The pool

- [x] 1.1 Add `src/lib/server/pool.ts` (design §1).
- [x] 1.2 Add `test/pool.test.ts`: order and concurrency, warm first, the first failure aborts the others and waits, a failed warm item, an outer cancel.

## 2. Callers

- [x] 2.1 Units and summary use `pool`; `JobStopped` replaces the `reset` flags.
- [x] 2.2 Exchanges and recheck use `pool` with `warmFirst`.
- [x] 2.3 Jev classify and turn names use `pool`; `mapPool` is removed.
- [x] 2.4 Cloud ASR uses `pool` (bug fix); a test in `cloud-asr-client.test.ts` fails without the fix.

## 3. Finish

- [x] 3.1 `AGENT.md`: a `pool.ts` row.
- [x] 3.2 `npm run check`, all Vitest and all e2e tests pass; the 38 bundles stay the same.
