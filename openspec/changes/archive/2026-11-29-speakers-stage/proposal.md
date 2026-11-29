## Why

The speakers step's pipeline was assembled separately in five route handlers:

- `POST /api/speakers`
- `POST /api/candidates`
- `PUT /api/runs/:id/speakers`
- `/speakers/suggest`
- `/speakers/rediscover`

The pipeline is: find candidates → suggest turns → merge → `assignment()` → `save` → `refreshUnitsStage`.

Because of that:

- **Checks were copied word for word.** The message "請先完成抓字幕和找候選人", the sample 403 and `refuseWhileRunning` appeared in both `suggest` and `rediscover`. The "no model" warning appeared in both `candidates` and `speakers`.
- **Cancellation differed between handlers.** `/api/speakers` used `runInRequest` and `suggest` used `trackRequest`. `rediscover` used neither, so neither 取消 nor deleting the run stopped its paid model calls. It failed only when it tried to save.
- **Every test needed the whole app.** Each test started the app plus a fake OpenRouter HTTP server.

## What Changes

- **New `src/lib/server/speakers-stage.ts`** with `candidatesForUrl`, `discoverSpeakers`, `suggestAgain`, `rediscover` and `saveSpeakers`. One helper does the checks, one helper does cancellation (`trackRequest`), and one helper finds candidates and builds the "no model" warning.
- **Each route is one call.** This matches `analysis/+server.ts`.
- **Bug fix:** `rediscover` can now be cancelled. `/speakers/cancel` and `cancelAll` (deleting the run) stop it, and nothing is saved.
- **Small improvements:**
  - candidate discovery now receives the cancel signal;
  - an abort during re-suggest always answers "已取消".
- **Model cost is unchanged.** The first suggestion (`POST /api/speakers`) still starts the cost from this attempt, because it redoes the step, like a full unit re-split. Re-suggest and rediscover add to the saved cost.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor with one bug fix (`skip_specs: true`).

## Impact

- **Code:**
  - new `server/speakers-stage.ts`;
  - the five routes;
  - a comment in `server/assignment.ts`.
- **Tests:** new `test/speakers-stage.test.ts` calls the module directly, with `DATA_DIR` and `fakeModel` and no HTTP server. It covers the checks, the rediscover merge and cost, the rediscover cancel, and the first suggestion without a run. The existing HTTP tests stay as they are.
