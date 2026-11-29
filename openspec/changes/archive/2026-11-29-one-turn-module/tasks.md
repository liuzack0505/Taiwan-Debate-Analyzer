## 1. The module

- [x] 1.1 Add `src/lib/shared/turns.ts` (design §1); move `turns` from `segment.ts` and `splitTurns` from `units.ts`.
- [x] 1.2 Add `test/turns.test.ts`: one fixture with skipped and empty cues through every kind.

## 2. Callers

- [x] 2.1 `SpeakersStep` and `server/assignment.ts` use `sectionTurns`.
- [x] 2.2 `exchangeIndex` uses `exchangeTurns`; `exchangeView` and `TrackGraph` use `speakingOrder`.
- [x] 2.3 `exchangeEstimateText` uses `exchangeTurns` (bug fix), with a test that fails without the fix.
- [x] 2.4 `Transcript`, `turn-order.ts`, `unit-split.ts` and the tests import from `turns.ts`.

## 3. Finish

- [x] 3.1 `CONTEXT.md` gets "Turn"; AGENT.md gets a `turns.ts` row.
- [x] 3.2 `npm run check`, all Vitest and all e2e tests pass (only the known `+layout.svelte` check error remains); the 38 bundles stay the same.
