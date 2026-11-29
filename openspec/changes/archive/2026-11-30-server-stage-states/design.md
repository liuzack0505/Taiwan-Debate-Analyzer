## Decisions

1. **One stage list.** `shared/stages.ts` holds the order and the names; `runs.ts` and `client/util.ts` re-export them so existing imports keep working. `redoWarning` uses `laterStages`.
2. **The server's run is the only source of step states.** Every start route already answers `{ run }`; `StepJob.start` hands it to `onStarted`, which calls `applyRun`. A speaker save (`PUT /speakers`), re-suggest and rediscover answer `{ run }` too. `localStage` stays only for marks the page alone knows (the first speaker discovery running, failed or cancelled).
3. **Clearing results is a reaction to a state change.** `Catalog` calls `onStages(id, before, after)` from `patch` and `loadRuns`. For the open run, analysis `→ pending` clears all results; summary `→ pending` clears the summary. While an analysis is pending the server has no analysis file, so this never drops a result the server keeps.
4. **The page's own confirmed actions still clear at once.** A confirmed speaker edit clears the results before the debounced save, so a second edit inside the 0.6 s window does not ask again. Finding speakers again, an analysis restart and a transcription redo also clear at once.
5. **A transcription redo resets later steps in `prepare`** (only for an existing run). This matches the redo prompt and the analysis restart; the end state after a finished transcription is the same as before.

## Risks

- A cancelled transcription redo now leaves the later steps reset (the user confirmed this in the redo prompt).
