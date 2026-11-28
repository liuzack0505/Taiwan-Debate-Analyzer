## 1. DebouncedSave (bugs d, f)

- [x] 1.1 Failing tests first: a speaker save pending when `runSplit` starts is not PUT later (d); corrections pending when the analysis is reset are not PUT (f).
- [x] 1.2 Add `client/debounced-save.svelte.ts` with `test/components/debounced-save.test.ts`, and use it for both saves (cancel on `runSplit` and on reset).
- [x] 1.3 All tests green; commit.

## 2. Info texts

- [x] 2.1 Move the bodies of `analyzeInfo`, `speakersInfo`, `summaryInfo`, `redoExchangesInfo` and `splitStatus` to pure functions in `client/step-info.ts`, with `test/step-info.test.ts`. AppState keeps `$derived` values that call them.
- [x] 2.2 All tests green; commit.

## 3. Catalog

- [ ] 3.1 Add `client/catalog.svelte.ts` (`app.catalog`), with `test/components/catalog.test.ts` (fake `api`). Move the readers and writers.
- [ ] 3.2 All tests green; commit.

## 4. Results

- [ ] 4.1 Add `client/results.svelte.ts` (`app.results`) and `invalidateFrom(stage)` / `hasAnalysis` on AppState. `liveView` reads `app.results`. Add `test/components/results.test.ts`.
- [ ] 4.2 Move the readers and writers. Rerun the 38-bundle snapshot (no server change expected).
- [ ] 4.3 All tests green; commit.

## 5. Assignment (bug e)

- [ ] 5.1 Failing test first: opening a run without a transcript after a run with marks shows no marks, segments, sections or sample flag (e).
- [ ] 5.2 Add `client/assignment.svelte.ts` (`app.assignment`) with `load(g)` / `clear()`. Move the readers and writers, and add `test/components/assignment.test.ts`.
- [ ] 5.3 All tests green; commit.

## 6. New-run form and context

- [ ] 6.1 Add `client/new-run.svelte.ts` (`app.newRun`). Move the readers and writers.
- [ ] 6.2 Add `client/context.ts` (`provideApp`, `getApp`, `appContext`). Components use `getApp()`, the layout provides it, and the component tests that patched the singleton pass their own `AppState`.
- [ ] 6.3 AGENT.md: the file map and the AppState section.
- [ ] 6.4 `npm run check`, all Vitest and all e2e tests green (except the two failures already on main); commit.
