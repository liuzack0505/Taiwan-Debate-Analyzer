## Context

A stage job's `work` runs in the background; `startJob` marks the step failed when it throws, but it does not abort `job.signal`. So the pool itself must stop its other items.

## Decisions

1. **The pool owns the failure rule.** One inner `AbortController` follows the outer signal; the first error aborts it. Each item receives the inner signal and passes it to its request. The pool waits for every item (no write after the failure) and throws the first error; an outer abort is thrown as the abort.
2. **Per-item errors stay with the step.** The summary keeps a failed candidate as an entry, and turn names keep a failed batch as "unknown"; they catch inside `fn`. Only errors that must stop everything leave `fn`.
3. **A reset step throws `JobStopped`.** `job.save` returning false now throws, which stops the other items; `startJob` already ends quietly on `JobStopped`.
4. **Callers keep their own cancel error.** Recheck throws its `cancelled` error and cloud ASR its `CloudAsrError('已取消')`, by wrapping the pool.
5. **The pool is in `server/`, not in `Job`.** Recheck, classify, turn names and cloud ASR do not know about stage jobs.

## Risks

- Jev classify and turn names now throw on cancel instead of returning holes; their callers already treat a cancel as an error.
- `callJev` takes no signal, so a Jev request in progress still runs to its end; no new one starts.
