# Proposal

## Why

After the public website was added, the user tried the local app and asked for a set of changes to step 1 (video source), step 2 (speaker segmentation), the analysis page and the policy summary. They are all in the working tree and are not committed. This change records them in one place: what changed, why, and which requirement covers each one.

## What Changes

**Step 1 (video source)**
- The reference transcript is read with the **names of the candidates**: a line starts with a speaker label only when the words before the colon are a confirmed candidate or the moderator (with or without a title). Other colons stay in the text.
- Candidate **numbers fill in by themselves** (smallest free number) and **follow the order** when the user drags a row by its number circle (arrow keys also work). This works on the new analysis page and on the candidate card of a saved run.
- A new run keeps its **video id and title from the start**, so the thumbnail and the video title stay on the page during the transcription. The new analysis page shows the video title with the address below it.
- A saved run shows the **reference transcript card** and the **candidate card** during the transcription, locked; both are editable when no transcription runs. The redo of step 1 uses the text in the reference field; an empty field removes the saved reference. After a redo of step 1 the page watches the transcription and then finds the candidates and the suggested turn points again.
- The candidate card of a saved run is editable (rename, number, add, delete, drag) and has the button to find the candidates again; the speaker step no longer has editing or the find-again button.

**Step 2 (speaker segmentation)**
- The side card for turn points (legend, confirm all, clear all) is removed. Suggested turn points stay in the transcript with the "建議" tag; the user removes or moves them like any other.

**Analysis page and summary**
- While the analysis runs, the page shows only the cancel button; the start button comes back when it stops.
- **Redoing a step clears the results of every later step on the page at once** (the server already did).
- The policy summary is made for **several candidates at the same time** (default 4, `SUMMARY_CONCURRENCY`).

**Specs.** All of the above is written in the delta specs of this one change (the earlier drafts `align-candidates-and-turn-points` and `restore-find-candidates-again` were merged into it).

Not in this change: the settings page.

## Capabilities

### Modified Capabilities
- `app-shell`: the candidate card (editable, locked during the transcription, find again), the reference transcript card, candidate numbers, the title and thumbnail, redo clears later steps, only cancel while the analysis runs.
- `speaker-identification`: candidates are edited in step 1 (the speaker step only shows them); suggested turn points are ordinary points with a tag; finding again is from step 1.
- `transcript-source`: speaker labels are found by candidate names; a new run keeps its video id and title from the start.
- `policy-summary`: candidates are summarized at the same time.

## Impact

- Server: `transcription.ts`, `runs.ts` (reference in the run, clear reference), `source.ts`, `summary-job.ts`, `speakers.ts`.
- Page: `app.svelte.ts`, `SourceStep.svelte`, `SavedCandidates.svelte`, `CandidateEditor.svelte`, `SpeakersStep.svelte`, `AnalysisPanel.svelte`; new `shared/candidates.ts` and `client/rowdrag.svelte.ts`.
- Tests, `AGENT.md`, both READMEs and `.env.example` are updated.
- Saved run files are unchanged, except that `reference.txt` can now be removed by a redo with an empty field.
