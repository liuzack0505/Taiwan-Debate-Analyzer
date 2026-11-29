## Why

`CONTEXT.md` has no "Turn", yet the code had at least six turn loops:

- `segment.ts` `turns`;
- `SpeakersStep` `sectionTurns` and the server's `kindTurns`, a copy with a comment that they must match;
- `units.ts` `splitTurns`;
- `server/exchanges.ts` `exchangeIndex`;
- `exchangeView` `turnOf`;
- `TrackGraph` `turnOf`;
- `step-info` `exchangeEstimateText`.

The rules differ on purpose in some places and by accident in one. The exchange estimate dropped skipped units before it counted turns, so "A, skipped, A" counted as one turn, while the server sends two requests for it. The estimate counted fewer requests than the server sends.

## What Changes

- **New `src/lib/shared/turns.ts`** with the five named kinds:
  - `turns`, moved from `segment.ts`;
  - `sectionTurns`;
  - `splitTurns` and `SplitTurn`, moved from `units.ts`;
  - `exchangeTurns`;
  - `speakingOrder`.
- The callers import the kind they need:
  - `SpeakersStep` and `server/assignment.ts` use `sectionTurns`;
  - `exchangeIndex` and `exchangeEstimateText` use `exchangeTurns`;
  - `exchangeView` and `TrackGraph` use `speakingOrder`;
  - `Transcript`, `turn-order.ts` and `unit-split.ts` import from the new module.
- **`CONTEXT.md`** gets the "Turn" entry.
- **Bug fix:** the exchange estimate counts turns like the server does. The estimate on the analysis card changes for runs with skipped content inside a speaker's turn.
- No other behaviour changes. The speaking order still merges across skipped units, because a skipped part is not another speaker; the direct-reply rule and the graph stacks depend on that.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor with one bug fix (`skip_specs: true`).

## Impact

- **Code:**
  - new `shared/turns.ts`;
  - changed `segment.ts`, `units.ts`, `exchanges.ts` (shared and server), `assignment.ts`, `unit-split.ts`, `turn-order.ts`, `step-info.ts`, `SpeakersStep`, `Transcript` and `TrackGraph`.
- **Tests:**
  - new `test/turns.test.ts`: one fixture with skipped and empty cues, run through every kind;
  - a new estimate test in `test/step-info.test.ts`;
  - the imports in the other tests are updated.
