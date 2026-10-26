## Why

The sentence units that Jev classifies are too short or badly cut, and the cause depends on the transcription model.

- With the current model (Whisper turbo) the transcript has punctuation, but it inserts "。" inside continuous speech. In the saved 98-minute debate 47% of the 703 sentences are under 20 characters and 121 are under 12; 119 of those start within 0.5 s of the previous sentence. Jev does worse on these: average function confidence 0.70-0.77 for sentences under 20 characters against 0.86 for the longest, 18-20% of the short ones under the 0.5 review threshold against 10%, and sentences under 8 characters labeled "other" 32% of the time against 5-11%.
- With Breeze-ASR-25 (the model chosen to fix Simplified Chinese output) the transcript has no punctuation (3 periods in 2,078 cues) and every cue gap is 0.00 s. The sentence builder then never finds an end and cuts at its 100-character cap: 204 units of 93-123 characters, each mixing several sentences.

Cutting by punctuation or by length cannot work for both. Asking Jev where a sentence ends can: on the Breeze transcript (2,078 requests, 68 s, about 5 cents) a hybrid rule gave 705 units with a median of 24 characters, a 14-60 spread and one unit under 12, and the units read as real sentences. Plain length grouping scored clearly worse against the current model's punctuation (precision 0.33 and recall 0.36, against 0.45 and 0.50).

## What Changes

- **Jev finds the sentence ends.** Before classifying, the analysis job asks Jev for every cue whether a sentence ends right after it (a yes/no question with the 3 cues before and the 2 cues after as context) and saves the probability for each cue. Transcript punctuation is not used to cut.
- **Cut rule** (named constants, tuned from the measurement): a unit ends after a cue when the probability is at least 0.7 and the unit has at least 40 characters, when the speaker changes, or when the unit reaches 70 characters (then at the cue with the highest probability seen since the unit passed 40 characters, else at the current cue). Units never cross a speaker change.
- **Jev also predicts the punctuation after each cue.** The same request asks a second question per cue: no mark, comma, enumeration comma (、), period or question mark. The marks are saved with the analysis (`marks`) and shown between the cues of a unit in the results table and the quotes, and after each cue in the transcript list once an analysis exists, so a long unit reads as sentences and clauses. The stored text of a unit (and its fingerprint) stays the plain cue text; the marks are for display only and are not sent to Jev for classification.
- **A unit is one row in the report.** The table, exports and response links show one row per unit with its combined text; it seeks to the start of its first cue and runs to the end of its last cue.
- **Give Jev the units after as well as before.** Each unit is sent with the 2 units after it (`context_after`) besides the 4 before, and the question says a unit can be part of a longer remark, to be understood with its neighbors while only the unit itself is judged.
- **Old analyses keep working.** Units are versioned. A saved analysis records its units version; reopening or continuing one rebuilds the sentences with that version (version 1 = today's punctuation builder), so labels stay on the right text. New and restarted analyses use version 2. The sentence-end probabilities are saved in `analysis.json`, so the browser rebuilds exactly the units the server classified, and a continued analysis does not ask Jev again.
- **No Jev key or mock mode:** without a Jev key (mock mode) the old punctuation builder is used and the analysis is recorded as version 1.
- Out of scope: how Whisper or Breeze writes text, the speaker split, LLM punctuation, and word-level parsing.

## Capabilities

### New Capabilities
- `sentence-units`: How the transcript is cut into the units that are classified and reported: Jev sentence ends, the cut rule and its limits, one row per unit, and the context each unit is classified with.

### Modified Capabilities
- `analysis-runs`: a saved analysis keeps the units version and the sentence-end probabilities it was built with, and is reopened and continued with them.

## Impact

- Code: `public/segment.js` (`buildSentences` gets a `version` option and, for version 2, a `cutAfter` input built from the saved probabilities; shared by the browser and `lib/analysis.js`), `lib/analysis.js` (sentence-end phase, saves `units` and `ends`, `contextAfter`), a new `lib/sentence-ends.js` for the Jev call, `lib/jev.js` and `lib/questions.js` (new question, `context_after`), `public/app.js`, tests, README/AGENT.md.
- Dependencies: none.
- Cost: about 1.2M extra Jev input tokens per 100 minutes for the ends (about 5 cents), plus roughly 30% more for the extra context. The analysis takes about a minute longer.
- Data: no migration; `data/` runs saved before this change stay readable as version 1.
