# Tasks

## 1. Sentence ends

- [x] 1.1 Add `lib/sentence-ends.js` (`findEnds`: one `choice` question per cue, 3 cues before and 2 after, 8 in flight, retries, progress, abort); verify with unit tests on a fake Jev: one request per cue, the context window at the start and end of the transcript, probabilities rounded to 2 decimals, a 429 retried, an abort stops early
- [x] 1.2 Add version 2 to `buildSentences` in `public/segment.js` with `END_P`, `UNIT_MIN`, `UNIT_CAP` and the `ends` input (version 1 stays today's code); verify with tests: a cut at a high probability only after 40 characters, no cut below the probability, a speaker change always cuts, the 70-character cap cuts at the best earlier cue, every cue text appears exactly once, ids sequential, `start`/`end`/`cue` from the first and last cue, and a golden test that version 1 equals today's output on the sample data
- [x] 1.3 Make `findEnds` also ask the `punctuation` question and return `{ ends, marks }`, save `marks` in `analysis.json`, and add `display` to version 2 units in `buildSentences`; verify with tests: marks follow the answers, a missing answer gives no mark, `display` has each mark after its cue, `text` and ids are unchanged by the marks

## 2. Analysis job and saved data

- [x] 2.1 Run the sentence-end phase first in the analysis job in `lib/analysis.js`: progress text, save `units: 2` and `ends` in `analysis.json`, skip the phase when `ends` is already saved for the same cue count, mock mode builds version 1 and records `units: 1`; verify with tests: a new analysis records `units: 2` and `ends`, a continue does not call Jev for the ends again, a failed phase fails the analysis (restart, since nothing is saved yet) and a failure during classification can be continued, mock mode works
- [x] 2.2 Make `buildItems` take `units` and `ends`, read a missing `units` as 1, and use the saved ones when continuing, correcting or reopening; verify with tests: an analysis saved without `units` continues without a 409 and keeps its labels on the same text, a restart discards old labels and uses version 2, building twice from the saved file gives identical ids and fingerprint
- [x] 2.3 Return `units` and `ends` with the saved analysis from the run endpoint and make `public/app.js` build with them, rebuilding after the sentence-end phase finishes; verify in the browser that a run saved before this change shows exactly the same rows and labels as before, and that a new analysis shows version 2 rows
- [x] 2.4 Add `CONTEXT_AFTER = 2` and `contextAfter` to the items, pass `context_after` from `lib/jev.js`, update the classification instruction in `lib/questions.js`; verify with unit tests on the built state (the last unit has no after-context, same format as the before-context) and that mock mode still works

## 3. Measure

- [x] 3.1 Write `scripts/spike-units.mjs` and run it on the Breeze run for version 1 and version 2 (both with context after); record average confidence, the share under 0.5, the share labeled "other", the units under 12 and at the cap in design.md, and retune the three constants if the acceptance rule in decision 7 is not met

## 4. Report and docs

- [x] 4.1 Make the analyze summary, the results table and the exports count units; verify in the browser that a unit is one row with combined text and seeks to its first cue, and with a test that an export record is one unit
- [x] 4.2 Document the sentence-end step, the cut rule and its constants, the saved `units`/`ends`, and the extra time and cost in `README.md` and `AGENT.md`; verify the documented values match the exported constants
- [x] 4.3 Show `display` in the results table and quotes and each cue's mark in the transcript list; verify in the browser that a multi-cue unit shows marks between its cues and that a run without marks looks as before
