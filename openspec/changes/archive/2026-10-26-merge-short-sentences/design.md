# Design

## Context

`buildSentences(cues, speakers, { gap, soft, hard })` in `public/segment.js` is the only place sentences are built, and it is shared: the browser calls it (`public/app.js`) and so does the server's analysis job (`buildItems` in `lib/analysis.js`). It ends a sentence at 。！？ or at a pause over 0.9 s, cuts long runs at a comma or at 100 characters, and returns `{ speaker, start, end, text, cue, id: 's<idx>', idx }`. A saved analysis stores labels by those ids plus a `fingerprint` (hash of id, speaker and text of every candidate sentence); a different fingerprint on continue is a 409. `lib/analysis.js` sends each candidate sentence to Jev with `context_before` (4 previous sentences). See proposal.md for why punctuation cutting fails for both models.

Measured on the Breeze transcript (2,078 cues, `/tmp/jev-ends/`): one Jev `choice` question per cue ("ends" / "continues") with 3 cues before and 2 after, 8 requests in parallel, 68 s, 1,168,673 input tokens. P(ends) median 0.59; at >= 0.5 57% of cues say "ends", so raw cutting gives median-15-character units with 428 under 12. Against the current model's 。！？ (609 ends, 598 aligned), the hybrid rule below had precision 0.45, recall 0.50, units median 24 (p10 14, p90 60, max 85). The reference is noisy (the current model writes commas where Jev sees an end), so the figures are a lower bound; the units were also read by eye and looked right.

## Goals / Non-Goals

**Goals:**
- Units that Jev can classify (about 15-70 characters, ends at real sentence ends), for both punctuated and unpunctuated transcripts.
- One row per unit in the report.
- Saved analyses never show a label on the wrong text; the browser and the server always build the same units.

**Non-Goals:**
- No change to transcription, the speaker split, or the classification categories.
- No LLM punctuation pass, no word-level parsing.

## Decisions

1. **Sentence-end phase in the analysis job.** New `lib/sentence-ends.js`: `findEnds(cues, { signal, onProgress })` returns an array of probabilities (rounded to 2 decimals), one per cue, by calling Jev for each cue with state `{ context_before: 3 previous cue texts, sentence: cue text, context_after: 2 next cue texts }` and one `choice` question `sentence_end` with criteria `ends` and `continues` (the wording in the measured script, which says the text has no punctuation and is cut into short lines). 8 in flight, retries on 429/529 like `lib/jev.js`. Probability = Jev's probability for `ends`. The phase runs first in the analysis job, reports progress ("找出句子結尾 n/N") and is skipped when `analysis.json` already has `ends` for the same cues (continue). Cancelling keeps nothing from this phase except a complete result: partial probabilities are not saved (the phase is about a minute).
2. **Units version 2 = cuts from the saved probabilities.** `buildSentences(cues, speakers, { version, ends })`: version 1 is today's code unchanged. Version 2 walks the cues of each speaker turn (a speaker change always cuts) and ends a unit after cue `i` when `ends[i] >= END_P` and the unit has at least `UNIT_MIN` characters; when the unit reaches `UNIT_CAP`, it ends at the cue with the highest probability since the unit passed `UNIT_MIN` characters (or at the current cue if none), the rest continuing into the next unit. Constants exported from `public/segment.js`: `END_P = 0.7`, `UNIT_MIN = 40`, `UNIT_CAP = 70`. Punctuation is ignored for cutting; the unit text is the cue texts joined as today. Alternatives considered: cutting at P >= 0.5 (428 units under 12), length grouping only (precision 0.33 / recall 0.36), merging short units afterwards (needs punctuation, which Breeze lacks).
3. **Storage and versioning.** `analysis.json` gains `units` (1 or 2; missing means 1) and, for version 2, `ends` (the probabilities). `buildItems({ transcript, speakers, units, ends })` builds with the saved version and probabilities when continuing, correcting or reopening, and with version 2 plus fresh probabilities for a new or restarted analysis. The fingerprint is computed from the units that were built. The run endpoint returns `units` and `ends` with the saved analysis so `public/app.js` builds the same units for display. If the transcript, and therefore the cue count, changed, the saved `ends` no longer matches: the existing fingerprint check refuses the continue.
4. **Fallback.** Mock mode (no Jev key) and a failed sentence-end phase are different: mock mode builds version 1 and records `units: 1`; a failed phase (after the retries) fails the analysis with the error, like a failed classification batch, and can be continued.
5. **Context after.** `CONTEXT_AFTER = 2` in `lib/questions.js`. `buildItems` adds `contextAfter` (next 2 units, same format as `context`), `lib/jev.js` passes it as `context_after`, and the classification instruction says: "`sentence` can be part of a longer remark. Use `context_before` and `context_after` only to understand what `sentence` refers to; judge `sentence` itself." This applies to every new classification call, whatever the units version (it changes only what Jev sees, not ids or fingerprints).
6. **UI.** `public/app.js` builds with the loaded analysis's `units` and `ends` (version 2 with no probabilities yet, for a run before its analysis starts, shows version-1 rows until the analysis creates them: the page rebuilds after the sentence-end phase finishes). The analyze summary counts units. No new controls.
7. **Measurement before the constants are accepted** (the confidence rule below was replaced by a hand check, see the result at the end) (`scripts/spike-units.mjs`): on the Breeze run, build version 1 and version 2 units, classify both with Jev (with context after), and compare average function confidence, the share under 0.5, the share labeled "other", the units under 12 characters, and the units at the cap. Version 2 is accepted if its low-confidence share is below version 1's and fewer than 2% of units are under 12 or at the cap; otherwise retune `END_P`, `UNIT_MIN`, `UNIT_CAP`.

8. **Punctuation per cue.** `findEnds` sends a second `choice` question `punctuation` in the same request (answered in parallel, no extra request) with criteria `none` (the line goes on, no mark), `comma` (，), `enumeration` (、, between items of a list), `period` (。) and `question` (？); the answer with the highest probability gives the mark. It returns `{ ends, marks }`; `marks[i]` is `''`, `'，'`, `'、'`, `'。'` or `'？'`, saved in `analysis.json` beside `ends`. `buildSentences` (version 2) adds `display` to each unit: the cue texts joined, each followed by its mark (the mark of a unit's last cue is kept, so a unit normally ends with 。 or ？ when Jev said so). `text` (used for ids, fingerprint, classification) stays the plain join. `public/app.js` shows `display ?? text` in the results table and quotes, and in the transcript list shows each cue's mark after its text when the open run has an analysis with `marks`.

## Risks / Trade-offs

- [Jev's end decisions can be wrong or noisy] → the `UNIT_MIN` and `UNIT_CAP` limits bound the damage; probabilities are saved, so limits can be retuned without calling Jev again; the measurement in decision 7 checks the effect on classification.
- [A genuinely short separate sentence ("大家好。") loses its own row] → accepted; its text stays in the unit and its time is the unit's start.
- [The analysis takes about a minute longer and costs about 5 cents more per debate] → shown as its own progress step.
- [Browser and server must build identical units] → both call the same `buildSentences` with the same saved probabilities; covered by a test that builds twice from the saved file.
- [Old analyses could attach labels to the wrong text] → version rule (decision 3); covered by tests on a version 1 analysis.

## Migration Plan

No data migration. Runs saved before this change are read as version 1; new ones use version 2. Rolling back means analyses saved with `units: 2` are read as version 1, fail the fingerprint check and must be re-run.

## Open Questions

- None open: the constants were accepted after the hand check (see the measurement result).

## Measurement result (task 3.1, accepted)

`scripts/spike-units.mjs`, Breeze run `4b371baa-...`, with context after, probabilities from the earlier spike (END_P 0.7, UNIT_MIN 12, UNIT_CAP 70):

| | units | median chars | under 12 | at cap | avg function confidence | under 0.5 | labeled "other" |
|---|---|---|---|---|---|---|---|
| version 1 (punctuation / length) | 199 | 105 | 2 | 96% (>= 93) | 0.810 | 10.6% | 5.0% |
| version 2 (Jev sentence ends) | 697 | 24 | 8 | 2.3% (>= 70) | 0.798 | 15.8% | 11.2% |

The confidence rule in decision 7 was not met (version 2's low-confidence share is higher). Version 1 units on this transcript are about 105-character blocks that mix several sentences, so Jev's confidence on them does not measure whether the classification is right. The acceptance check was replaced by a hand check (decision made with the user): the same three 90-second stretches (11:30, 45:00, 80:00) cut both ways at `END_P` 0.5 were read side by side. Version 1 gave 9 blocks of several sentences each; version 2 gave 38 units, mostly single sentences, with 3-4 wrong cuts (a sentence cut in two at 11:43, a name cut at 45:40, two questions merged at 81:13). The user accepted version 2, then asked to keep `END_P` at 0.7 (an earlier try at 0.5 was rolled back), with `UNIT_CAP` 70. The hand check above was read at `END_P` 0.5 and `UNIT_MIN` 12. Afterwards `UNIT_MIN` was raised from 12 to 40 at the user's request: on the Breeze run (saved probabilities, `END_P` 0.7) that gives 400 units with a median of 51 characters and a maximum of 84, one unit under 40 (the last one) and 32 units (8%) over 70 characters, because the cap is checked after a cue is added. Speakers were not split in this check (one speaker). These units were not hand-checked.
