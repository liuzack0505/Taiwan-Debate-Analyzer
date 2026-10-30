# Old app vs new app (task 3.8)

Old: commit 7b3d65a (`server.js` + `public/`). New: this branch, built. Both in mock mode, on copies of the same data folder (the one real run in `data/` plus the old-format fixtures from `e2e/old-runs.spec.ts`), YouTube player stubbed.

| Compared | Lines | Turns | Result rows | Differences |
|---|---|---|---|---|
| run list | - | - | - | identical |
| run 11111111 | 122 | 13 | 38 | identical |
| run 22222222 | 122 | 13 | 18 | identical |
| run 33333333 | 122 | 13 | 0 | identical |
| run 44444444 | 122 | 13 | 35 | identical |
| run 55555555 | 122 | 13 | 0 | identical |
| run f05c2747 | 2085 | 20 | 389 | identical |
| sample analysed (mock) | 122 | 13 | 35 | identical |

## Differences

None.

Page errors: old 0, new 0.

## Intended differences (not compared here)

- Each run has an address, `/runs/<id>`; the old page had one address for everything. Covered by `e2e/runs.spec.ts`.
- Transcription is a server job: the page shows its progress from the server, a reload shows it again, and closing the page does not stop it; the old page streamed it and stopped it when the page closed. Covered by `e2e/source.spec.ts` and `test/transcript-server.test.ts`.
- The analysis estimate no longer mentions the removed sentence-end pass, and the transcription progress text says the page can be closed.
- Comparison method: the old page only hides the results of a run without an analysis (the previous run's tables stay inside), so results are compared only when the results section is visible.
