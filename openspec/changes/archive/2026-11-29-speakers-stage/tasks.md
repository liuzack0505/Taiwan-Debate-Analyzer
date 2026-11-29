## 1. The module

- [x] 1.1 Add `src/lib/server/speakers-stage.ts` (design §1, §2).
- [x] 1.2 Each of the five routes becomes one call.

## 2. Bug fix

- [x] 2.1 `rediscover` goes through `cancellable` (design §3).
- [x] 2.2 Add `test/speakers-stage.test.ts`. It calls the module directly and covers the checks, the rediscover merge and cost, the rediscover cancel (which fails without the fix) and the first suggestion without a run.

## 3. Finish

- [x] 3.1 AGENT.md: add a `speakers-stage.ts` row, and note that rediscover can be cancelled.
- [x] 3.2 `npm run check`, all Vitest and all e2e tests pass (only the known `+layout.svelte` check error remains); the 38 bundles stay the same.
