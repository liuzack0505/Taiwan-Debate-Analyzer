# Design

## Context

`analysis.json` holds the model's labels and `overrides`, a list of `[sentenceId, category]` pairs for the category corrections. The page keeps the labels unchanged and uses `eff(id)` for the category. The other fields (topic, target, defense type, evidence) are read straight from the labels by the statistics, the attack pairs, the summary and the bundle.

## Decisions

**A second object for the field corrections.** `analysis.json` gets `edits: { [sentenceId]: { topic?, target?, defenseType?, hasEvidence? } }`. The category stays in `overrides` so that old files and code are unchanged. An edit that equals the model's value is removed, so "no difference" is never stored.

**Effective labels in one place.** `withEdits(labels, edits)` in `shared/label-edits.ts` returns the labels with the corrections applied (`hasEvidence` becomes 1 or 0). The page, the summary job and the bundle builder all use it, so every number agrees. The page keeps the model's labels in `labels` and gives `viewLabels` to the components.

**Which control for which category.** The detail column is chosen from the effective category. A value that the model gave but the control cannot offer (for example the target "host" or the defense method "counter-attack") is shown and kept as an extra option, so opening a list never changes a value. When the model value does not fit the category (for example a defense sentence whose defense method is "not defense"), the control shows "未選" until the user chooses. Switching a sentence's category keeps its other edits but hides them while they do not apply.

**Saving.** The same delayed save as the category correction sends `overrides` and `edits` together to `PUT /api/runs/:id/overrides`. The route validates the values (known topics, known defense methods, a candidate id or none/host/other for the target, a boolean for evidence) and writes only those two fields. The page still cannot write labels.

**Everything that reads labels uses the effective ones.** Composition and attack numbers and the attack panel follow because they receive `viewLabels`. The summary job applies `withEdits` before choosing a candidate's policy sentences; a topic edit therefore changes the input and marks a made summary as out of date. The bundle applies the edits before it keeps the fields, so the published state becomes "changed" after an edit. The download rows use the effective values and keep the model's category in `function_model`.

## Risks

- A lot of controls in a long list: the list already shows 20 rows at a time.
- A topic edit on a sentence that is not self-promotion cannot be made in the list, because the topic control belongs to self-promotion only. This follows the request; the summary only needs the topic of self-promotion and defense sentences, and a defense sentence keeps the model's topic.
