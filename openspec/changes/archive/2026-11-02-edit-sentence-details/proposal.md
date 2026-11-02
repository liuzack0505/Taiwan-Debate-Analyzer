# Proposal

## Why

The sentence list on the sentence classification page shows only the category and the confidence, and only the category can be corrected. The model gives more for each sentence: the topic, the target of an attack, the defense method and whether there is specific evidence. The user wants to see all of them next to the sentence and to correct them, as the model can be wrong about them too. The details that apply depend on the category, so the list shows the matching one in a column of its own.

## What Changes

- The sentence list gets two more columns after the category, before the confidence:
  - a **detail** column that depends on the category: for self-promotion the **topic** (policy or character), for attack the **target** (a candidate, or none), for defense the **defense method** (denial, shifting blame, minimizing, promising to correct, apology); for other the column is empty;
  - an **evidence** column (yes or no) for self-promotion, attack and defense.
- The category, the detail and the evidence are all **editable** in the list. A change is saved in the run like the category correction, and the model's own values are kept unchanged.
- The edited values are used everywhere the labels are used: the composition and attack numbers, the attack panel, the policy summary (topic and category decide which sentences it uses, and a topic change makes a made summary out of date), the downloads, and the published bundle.
- The spec that said the list has no topic, target and defense columns is changed.

Not in this change: the settings page, the public site's layout, the confidence column.

## Capabilities

### Modified Capabilities
- `app-shell`: the sentence list columns; the list edits the details.
- `analysis-runs`: manual corrections include the details, and are still the only thing the page may write.
- `analysis-publishing`: the bundle holds the corrected details.
- `policy-summary`: the topic the summary uses includes the user's correction.
- `attack-details`: the matrix and the panel follow target corrections.

## Impact

- New shared code `src/lib/shared/label-edits.ts`; `analysis.json` gets an optional `edits` object (missing means no edits; old runs open unchanged).
- Server: the corrections route accepts `edits`; the analysis job keeps them; the summary job and the publish module apply them.
- Page: `SentenceList.svelte`, `AppState` (edits, effective labels, saving), the download rows.
- Tests, `AGENT.md` and the specs.
