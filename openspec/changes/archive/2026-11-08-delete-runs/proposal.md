# Proposal

## Why

The home page lists every run that was ever made, including tests, failed runs and runs that cannot be read. The user cannot remove them from the app. The only way to remove one now is to delete its folder under `data/` by hand, and that leaves a published copy in `examples/` on the public site.

## What Changes

- Each tile on the home page gets a delete button. Unreadable tiles get one too.
- A click on the delete button opens a confirmation in the tile. The confirmation names the run and says that the delete cannot be undone. Nothing is deleted until the user confirms. The app does not use a browser dialog.
- New API: `DELETE /api/runs/:id`. It does these steps, in this order:
  1. It stops every job that is running for the run (transcription, speaker suggestion, unit splitting, analysis, policy summary).
  2. It unpublishes the run when it is published (its bundle and its index entry in `examples/`).
  3. It removes the folder `data/<id>/`.
- A job that stops because of the delete does not write to the run again, does not create the folder again and does not log an error.
- After the delete, the tile goes away without a reload of the page. When the run cannot be found, the app shows the same message as other runs that are not found.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `analysis-runs`: a run can be deleted. The delete stops its jobs, unpublishes it and removes its folder.
- `app-shell`: a tile has a delete button with a confirmation in the tile.

## Impact

- `src/lib/server/runs.ts`: a new `deleteRun(id)`. It removes the folder in the run's write queue. It also keeps a set of deleted ids, so that a late write from a stopped job is ignored.
- `src/lib/server/state.ts`: the set of deleted ids.
- The cancel functions of the jobs are called from one place: `cancelTranscription`, `cancelSpeakerJob`, `cancelUnits`, `cancelAnalysis` and `cancelSummary`.
- `src/lib/server/publish.ts`: `unpublish(id)` is used again, with no change.
- New `DELETE` handler in `src/routes/api/runs/[id]/+server.ts`.
- `src/lib/components/RunTile.svelte`: the tile becomes a wrapper with an open button and a delete button, because a button cannot hold another button. The confirmation is in the tile.
- `src/lib/client/app.svelte.ts`: a `deleteRun(id)` that calls the API and removes the run from `app.runs`.
- Tests: server tests for the delete (normal, unreadable, published, running, bad id, unknown id), a component or e2e test for the tile, and the confirmation. README, README.en and AGENT describe the delete.
- No new dependency and no change to the saved file formats.
