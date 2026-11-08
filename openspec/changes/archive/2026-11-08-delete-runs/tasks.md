# Tasks

## 1. Server

- [x] 1.1 Add `deleted: Set<string>` to `ServerState` in `state.ts`. Add `RunDeleted` to `runs.ts` (a `RunError` with 404 and the message 「這次分析已經刪除」), and make `withLock` throw it for a deleted id. Verify: a unit test deletes a run, and then `setStage` on that id rejects with `RunDeleted` and does not create the folder.
- [x] 1.2 Add `runs.deleteRun(id)`. It does these steps in this order:
  1. check the id (400) and the folder (404);
  2. mark the id as deleted;
  3. abort and remove the jobs of the id in the five job maps;
  4. call `unpublish(id)`;
  5. remove the folder in the run's queue.

  Verify: unit tests for a finished run, an unreadable run (broken `run.json`), a published run (the bundle and the index entry are gone), a bad id and an unknown id. Use a scratch `DATA_DIR` and `EXAMPLES_DIR`.
- [x] 1.3 Add `logJobError(e)` and use it at the places where jobs log errors at their end (transcription, units, analysis, summary, speaker suggestion). It ignores `RunDeleted`. Verify: a test starts a mock analysis, deletes the run while it runs, and checks that the job stops, the folder does not come back and `console.error` is not called.
- [x] 1.4 Add `published: boolean` to `RunSummary` in `listRuns()`. Read the index one time for the whole list. Verify: the runs server test checks the flag for a published run and an unpublished run.
- [x] 1.5 Add the `DELETE` handler in `src/routes/api/runs/[id]/+server.ts` (→ `{ deleted: true }`). Verify: a server test gets 200, then a 404 from `GET` of the same id, a 400 for a bad id and a 404 for an unknown id.

## 2. Home page

- [x] 2.1 Add `app.deleteRun(id)` in `app.svelte.ts`. It calls the API, removes the run from `app.runs` on success, and throws on an error so that the tile can show the error.
- [x] 2.2 Change `RunTile.svelte`:
  - a wrapper that holds the open button (or the unreadable `<div>`) and a delete button `[data-delete-run]`;
  - the delete button shows on hover or focus, and always on touch screens;
  - the confirmation in the tile (`role="alertdialog"`): the title, 「刪除後不能復原」, the notes for a published run and a running step, and the buttons 刪除 / 取消; Escape cancels;
  - an error stays in the confirmation.

  Verify: a component test shows that the delete button does not open the run, that cancel keeps the tile, that the notes show for a published run and a running run, and that the unreadable tile has a delete button.
- [x] 2.3 e2e: on the home page, delete one of two runs. The tile goes away, the address stays `/`, and after a reload the run is still gone. Cancel keeps the tile. Verify: `npx playwright test` passes.

## 3. Checks and docs

- [x] 3.1 Run `npx vitest run`, `npx svelte-kit sync && npx svelte-check` and `npx playwright test`. All must pass. Tests use only scratch data and examples folders, never the real `data/`, `examples/` or `.env`.
- [x] 3.2 Look at the home page in the browser at desktop width and phone width, with a scratch `DATA_DIR` that holds copies of runs. Do not delete real runs. Take a screenshot of the delete button and of the confirmation, and save them in the scratchpad.
- [x] 3.3 Update README.md, README.en.md and AGENT.md for the delete: the tile button, the API, and that the delete also unpublishes the run and stops its steps.

## Workflow follow-up

- `/opsx:archive`, then commit and push when the user asks.
