# Tasks

## 1. Inputs and shapes

- [x] 1.1 Add `src/lib/shared/policy.ts` with `policyInputs({ sentences, labels, overrides, candidates })` (own sentences, topic policy, effective function acclaim or defense; entries `{ id, time, text, promise, evidence }`) and the summary types in `src/lib/shared/types.ts`; verify with unit tests: acclaim and defense are included, attack / character / other speakers / unlabelled sentences are not, an override moves a sentence in or out, the order follows the transcript, the promise and evidence hints use the 0.5 threshold
- [x] 1.2 Add `summaryStale(summary, inputs)` in the same file (per candidate: the saved `inputIds` differ from the current input ids); verify with unit tests for no change, an added sentence, a removed sentence, a candidate with no summary, and an irrelevant category fix

## 2. The summary step and server job

- [x] 2.1 Add the `summary` step: `StageName`, `STAGES`, `FILES` (`summary.json`), the label, `createRun` with it pending, `readRun` filling a missing summary step with pending, and a `runs` helper that saves a step file only while the step is still `running`; verify with unit tests: a new run has four pending steps, a run.json saved with three steps opens with a pending summary, redoing the analysis or the speakers removes `summary.json` and sets the step pending, a restart marks a running summary failed (interrupted), the guarded save writes nothing once the step is no longer running
- [x] 2.2 Add `src/lib/server/policy-summary.ts`: the prompt (decision 5), `validateSummary` (decision 6: limits, citation filtering, empty = unusable), the `model` option for `chat()` and `SUMMARY_MODEL`; verify with unit tests on a fake `chat`: valid output is kept, more than 3 directions or 5 ideas is cut, invalid citations drop ideas and directions, non-JSON and empty output are retried and then fail, the prompt contains only the candidate's input sentences and the neutrality rules
- [x] 2.3 Add the job (`startSummary` with `restart` and `continue`, `cancelSummary`, `isSummarizing`, `state.summaryJobs`): requires the analysis done, one request per candidate in order, per-candidate guarded saves, the `truncated` cap, an error per failed candidate, step done only when every candidate has a result, otherwise failed "n 位候選人失敗", cancel records failed "已取消"; verify with tests: results are saved after each candidate, a failing candidate does not stop the next, `continue` summarizes only the candidates without a result, a cancel stops further requests and keeps saved ones, an earlier step redone mid-run makes the job write nothing, `analysis.json` is byte-for-byte unchanged by a run, failed or cancelled
- [x] 2.4 Add the endpoints `POST /api/runs/:id/summary { mode? }` and `POST /api/runs/:id/summary/cancel`, make the analysis start and `PUT /api/runs/:id/speakers` answer 409 while a summary runs, and add the new step to the progress report; verify with HTTP tests: status codes for a bad id or mode, no run, analysis not done, a running summary, cancel without a job, the refusals during a summary, and the progress report shows `{ phase: 'summary', done, total }` while it runs

## 3. Page

- [x] 3.1 Add `PolicySummary.svelte` and the `app.svelte.ts` actions (`startSummary(mode)`, `cancelSummary`, a poll of the progress report that stops when the job stops and then reloads the run, `summaryStale`), place it between the statistics and the sentence list, show four steps in `RunList` and the run bar (the run bar's "從這一步繼續" starts the summary), show the disclosure, progress, per-candidate errors and the out-of-date banner; verify with component tests: button states, directions and ideas render with timestamps, the cited sentence text toggles, a stale candidate shows the banner, an error is shown for one candidate while others render, a finished run offers the summary as the next step
- [x] 3.2 Add `summary` to the JSON export; verify with a test that the export contains the saved summary and the CSV is unchanged
- [x] 3.3 Add a Playwright test using the fake OpenRouter in `e2e/support.ts`: run the sample analysis, press the button, see the directions and ideas with timestamps, change a category and see the out-of-date banner; verify it passes

## 4. Docs

- [x] 4.1 Update `AGENT.md` (file map, steps, endpoints, the `summary.json` shape, the roadmap item), `README.md`, `README.en.md` and `.env.example` (`SUMMARY_MODEL`); verify the documented endpoints, fields and variable match the code
