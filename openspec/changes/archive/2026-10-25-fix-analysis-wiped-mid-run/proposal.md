# Proposal

## Why

A run's analysis was saved as done with only the last 143 of 703 candidate sentences, so 侯友宜 showed no results. The analysis loop runs in the browser and fills the page's shared label map. Opening a run, loading a transcript or re-splitting clears that map while the loop is still running. The loop then saves what is left and marks the step done. The same loop can also save into the wrong run, and it leaves the step stuck as `running` when the tab is closed. A long analysis also loses all its work when anything interrupts it, although most of the Jev calls have already been paid for.

## What Changes

- The server runs the analysis as a background job that belongs to the run, not to a browser request. The page starts it, and after that the page only reads state. Closing the tab, reloading, opening another run or loading another transcript never changes a running analysis.
- The server saves the labels after every batch, so an interrupted analysis keeps its partial result.
- The user can cancel a running analysis from the page. A cancelled, failed or interrupted analysis keeps its partial labels, and the user chooses to continue from the first batch not yet analyzed, or to start again from batch 1.
- The page shows progress by reading the run state again and again. Reopening a run that is still analyzing shows its live progress.
- The step is done only when every candidate sentence has a label. A second start while the analysis is running is refused.
- Manual category corrections are saved through their own request, so they cannot replace the labels.
- **BREAKING**: `PUT /api/runs/:id/analysis`, `PATCH /api/runs/:id/stages/analysis`, `POST /api/classify` and `POST /api/link` are removed. Only the page used them.

## Capabilities

### New Capabilities

### Modified Capabilities
- `analysis-runs`: the analysis step becomes a server job independent of the browser, saves partial labels after each batch, can be cancelled, continued or restarted, and is done only when complete. Manual corrections are saved separately from the labels.

## Impact

- `server.js`: new routes to start, cancel and read an analysis job and to save corrections; removal of `/api/classify`, `/api/link` and the two analysis routes above.
- `lib/`: a new job module (`lib/analysis.js`) that rebuilds sentences, runs batches, saves after each batch and honors a cancel; `lib/jev.js` accepts an abort signal; `lib/runs.js` refuses a step already running and keeps partial analysis files.
- `public/segment.js`: the server imports it, so it must stay free of DOM code.
- `public/app.js`: the analyze handler becomes start, poll and display; the run bar offers cancel, continue and restart.
- Tests: new server tests in mock mode.
- Out of scope: the transcript and speaker-split steps still stop when the browser disconnects. They are a separate change.
- Runs already saved with partial analysis stay as they are. Their analysis step is `done` with no marker, so the user starts it again with restart.
