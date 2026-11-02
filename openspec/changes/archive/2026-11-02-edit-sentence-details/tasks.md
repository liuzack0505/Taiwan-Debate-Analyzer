# Tasks

## 1. Shared code and the server

- [x] 1.1 Add `src/lib/shared/label-edits.ts` (`LabelEdits`, `withEdits`, the option lists, a validator) and `test/label-edits.test.ts`
- [x] 1.2 Let `PUT /api/runs/:id/overrides` accept and validate `edits`, keep them when the analysis job writes the file, and tests over HTTP (bad values, a good edit, labels untouched)
- [x] 1.3 Apply the edits in the summary job and in the bundle (`buildBundle`, `publish`), with tests for the topic edit (input and out-of-date) and the bundle

## 2. The page

- [x] 2.1 `AppState`: `edits`, `viewLabels`, `setEdit`, saving together with the category corrections, loading and clearing; the statistics, the attack panel, the summary check and the downloads use the effective labels
- [x] 2.2 `SentenceList.svelte`: the detail and evidence columns with the editable controls as in the spec; component tests for each category, the extra option, the "not chosen" state and the edit events

## 3. Quality, docs and end to end

- [x] 3.1 e2e: edit a target and see the matrix move, edit a topic and see the summary go out of date, reload and see the edits, and the published state becoming "changed"
- [x] 3.2 Update `AGENT.md`; `npm run check`, `npm test`, `npm run test:e2e` pass; `openspec validate edit-sentence-details --strict` passes
