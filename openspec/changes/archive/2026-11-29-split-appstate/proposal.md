## Why

`AppState` (`src/lib/client/app.svelte.ts`, 1110 lines) holds every piece of page state in one class:
- the run catalog;
- the new-run form;
- the speaker assignment and its saves;
- the analysis results and the saves of the user's fixes;
- the jobs, the session, the info texts and publishing.

Its parts reach into each other freely, and the following problems follow from that:

- **Copied invalidation.** `resetAnalysis()` followed by `showResults = false` appears 6 times, and the "has an analysis" test 4 times.
- **Two debounced saves** (the speakers and the user's fixes) are written by hand, and each has a bug:
  - **d:** `runSplit` clears the speakers save timer but keeps the pending body, so a later `flushSave` can PUT the old marks over the new ones.
  - **f:** `resetAnalysis` leaves the pending corrections, so they are still PUT 500 ms later.
- **Bug e:** `openRun` for a run without a transcript returns before it resets the speaker state, so the previous run's marks, segments, sections and sample flag stay.
- **The singleton.** Every component imports the singleton `app`, so component tests patch one global object.

## What Changes

Six steps, each committed with all tests green:

1. **`DebouncedSave`** (`client/debounced-save.svelte.ts`): the timer, the pending body, `flush` and `cancel`. Both saves use it. Fixes d and f, test-first.
2. **Info texts as pure functions** (`client/step-info.ts`): `analyzeInfo`, `speakersInfo`, `summaryInfo`, `redoExchangesInfo` and `splitStatus`. AppState keeps `$derived` values that call them.
3. **`app.catalog`** (`client/catalog.svelte.ts`): the runs, the collections, the chosen collection and the optimistic stage overlay (`localStage`).
4. **`app.results`** (`client/results.svelte.ts`): the units, the four label maps, the points, the meta, `partial` and the summary, with their derived views (`viewLabels`, `exchanges`, `pointChains`, `exploreUnits`, `unitsById`, `labelsComplete`, `summaryStale`), `eff`, `setOverride` / `setEdit`, the corrections save, `apply(g)` and `clear()`.
   - `liveView` reads `app.results`.
   - One `app.invalidateFrom(stage)` replaces the copies of `resetAnalysis()` + `showResults = false` and `#forgetAfter`.
5. **`app.assignment`** (`client/assignment.svelte.ts`): the cues, the candidates, the moderator, the marks, the segments, the speakers, the sections, the split, the save status, the edit confirmation, suggest / rediscover and the speakers save. Fixes e, test-first: `load(g)` and `clear()` reset all of it.
6. **`app.newRun`** (`client/new-run.svelte.ts`): the url, the candidate rows, find, load, the sample and the transcribe request. Then **`getApp()`**: components read the app from Svelte context; the root layout provides it, and component tests pass their own `AppState`.

What stays in `AppState`:
- the session: `openRun` / `closeRun` call each module's `load` / `clear`;
- `jobs`, `busy`, navigation (`view`, `stepPick`, `setStep`, `resultsTab`), config, units, publishing, redo and `seek`.

No user-visible change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None (refactor, `skip_specs: true`).

## Impact

- **Code:** new client modules `debounced-save.svelte.ts`, `step-info.ts`, `catalog.svelte.ts`, `results.svelte.ts`, `assignment.svelte.ts` and `new-run.svelte.ts`. AppState shrinks. About 25 components and routes change their `app.x` reads to `app.<module>.x` and get the app with `getApp()`.
- **Tests:**
  - new module tests with a fake `api` and fake timers (`debounced-save`, `catalog`, `results`, `assignment`);
  - failing tests first for d, e and f;
  - the component tests that patched the singleton pass their own `AppState` through context;
  - every e2e test stays green.
- **Docs:** AGENT.md (the file map and the AppState section).
