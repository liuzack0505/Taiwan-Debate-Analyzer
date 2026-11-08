# Design

## Context

- Runs are folders `data/<uuid>/` (`runs.ts`). The code checks every path with `runPath()` and keeps it in the data directory. All writes to one run go through a queue (`withLock`), and only `createRun` creates a folder (`mkdir`). The audio of a transcription is in a temporary folder outside `data/`.
- Running jobs are kept in memory in `state.ts`: `transcriptionJobs`, `speakerJobs`, `unitJobs`, `analysisJobs` and `summaryJobs`. Each job has an `AbortController`. When a job stops, it writes its last state (for example `setStage(..., 'failed')`) and logs other errors with `console.error`. The `cancel*` functions throw 404 when there is no job.
- A publish puts `examples/<id>.json` and an entry in `examples/index.json`. `unpublish(id)` removes both, does nothing when the run is not published, and runs in its own queue.
- A home tile (`RunTile.svelte`) is one `<button>` that opens the run, or a `<div>` when the run cannot be read. A step uses a confirmation bar in the page (`#redo-ask` in `StepHead`), not a browser dialog.

## Goals / Non-Goals

**Goals:**
- Delete one run from its tile, after a confirmation in the tile.
- Leave nothing behind: no running job, no published copy, no folder.
- A job that stops because of the delete ends quietly.

**Non-Goals:**
- No delete of many runs at one time, and no undo or trash folder.
- No delete from the run page. This can be added later.
- No change to the public read-only site. It reads `examples/` when it is built, so a deleted run goes away from it at the next build.

## Decisions

### `runs.deleteRun(id)` does the work in a fixed order
1. `runPath(id)` checks the id: 400 for a bad id. The run is found when its folder exists, even when `run.json` cannot be read. When the folder does not exist, the answer is 404.
2. The id goes into `state.deleted`, a `Set<string>`.
3. The `AbortController` of every job of the id is aborted directly in the five job maps. The `cancel*` functions are not used, because they throw when there is no job. The entries are removed.
4. `publish.unpublish(id)` is called.
5. In the run's queue (`withLock`), `rm(data/<id>, { recursive: true, force: true })` runs. Because of the queue, a write that started before the delete ends first, and then the folder is removed.

The id stays in `state.deleted` until the server restarts. Run ids are UUIDs and are never used again, so the set stays small.

*Alternative:* wait for each job to end before the folder is removed. This was rejected because the jobs have no promise to wait for, and a transcription can take some time to stop. Steps 2 and 5 give the same result.

### A late write to a deleted run is skipped quietly
`withLock` throws `RunDeleted` (a `RunError` with 404 and the message 「這次分析已經刪除」) for an id in `state.deleted`, before it starts the function. Every write goes through `withLock`, so a stopped job cannot write a file. Only `createRun` creates folders, and it uses a new UUID, so the folder cannot come back.

The jobs log errors in a small number of places, at the end of each job. These places use one helper, `logJobError(e)`, which ignores `RunDeleted`. A stopped job does not write 「已取消」 to the run because the run is gone.

### API
`DELETE /api/runs/:id` → `{ deleted: true }`. The errors come from `respond()` as for the other routes: 400 for a bad id and 404 for an unknown id. The route is in the same file as `GET /api/runs/:id`.

### The tile
`RunTile` becomes a `<div class="tile-wrap">` with these parts:
- The current open button (or the unreadable `<div>`).
- A small delete button (`[data-delete-run]`, aria-label 「刪除這筆分析」) at the top right of the picture. It shows when the pointer is on the tile or the tile has focus, and it always shows on touch screens (`@media (hover: none)`).

A click on the delete button shows a confirmation that covers the body of the tile (`role="alertdialog"`, `#delete-ask-<id>`). It contains:
- 「刪除「{title}」？刪除後不能復原。」
- 「也會取消發佈。」 when the run is published. The tile does not know this now, so `listRuns()` adds `published: boolean` to each summary, from `readIndex()`. The index is read only one time for the whole list.
- 「進行中的步驟會停止。」 when a step is running. The tile knows this from `stages`.
- The buttons 刪除 (danger style) and 取消. Escape cancels.

`app.deleteRun(id)` calls the API and removes the run from `app.runs`. On an error, the confirmation stays with the message.

## Risks / Trade-offs

- [The user deletes the wrong run] → The confirmation names the run, and the delete button is small and away from the open area. There is no undo. This is said in the confirmation.
- [The run is open in another tab] → Its next poll gets a 404, and the page shows the usual 「找不到這次分析」.
- [A job that ignores its abort signal still runs some work] → The work cannot write, because `withLock` refuses the id, and its error is not logged. It ends when its current request ends.
- [A publish request comes in the same moment as the delete] → `publish` reads the run first and fails with a 404 after the folder is removed. When it comes before the unpublish, the unpublish removes its result, because both use the publish queue.
