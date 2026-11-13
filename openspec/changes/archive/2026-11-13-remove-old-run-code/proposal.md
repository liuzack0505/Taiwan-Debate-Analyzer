# Proposal

## Why

AGENT.md has the principle "no compatibility code for old runs": an old run may break or show less, and the owner makes a new run. The principle came after much code that opens runs saved by older versions of the app. That code is still there. It makes the unit builder, the analysis job, the page state and the public adapter longer and harder to read, and it has its own tests and specs that every new change must keep green. New runs never use it. AGENT.md also describes code that is gone (`CURRENT_UNITS = 3`, the step handling of runs saved with three or four steps).

## What Changes

- Remove the unit builders of versions 1 (punctuation, pause and length) and 2 (Jev's sentence-end probabilities) from `segment.ts`, with `END_P`, `UNIT_MIN`, `UNIT_CAP` and the predicted punctuation (`display`, `marks`). Keep version 3 (the starting sentences: the unit step, the estimate before an analysis, the fallback) and version 4 (the units of every analysis).
- The analysis job, the summary job, the publish code and the corrections route read every saved analysis as version 4 with its saved grouping. Remove the branches for other versions and for a version 4 analysis without a grouping.
- The page reads the version 4 units of an analysis and the version 3 sentences before one. Remove the version state, the Jev probabilities and the predicted punctuation in the transcript.
- The page reads the turn points (`marks`) of the speakers file and does not convert speakers that were saved without them.
- A correction with an unknown field, such as the old evidence field, is refused like any other unknown value.
- The public site reads every bundle as the current format. The bundle has no `display` text.
- Remove the label of the old local transcription source (`whisper`).
- Remove the e2e tests of old runs (`e2e/old-runs.spec.ts`, `e2e/old-runs-fixtures.ts`) and the unit tests that test only old formats. Move the e2e test of a sample run, which is a current kind of run, to the analysis tests.
- Remove the spec requirements and scenarios that promise that old runs, old analyses or old bundles keep working.
- Make AGENT.md describe the code as it is: the unit versions, the run steps, the data flow and the file map.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities
- `analysis-runs`: a saved analysis is version 4; corrections with unknown fields are refused; no old versions are rebuilt.
- `analysis-publishing`: no scenario for analyses of versions 1 to 3.
- `public-site`: no scenarios for bundles of the first format.
- `reply-chains`: the requirement about older analyses is removed.
- `reply-classification`: no scenario for runs made before reply judgments.
- `app-shell`: the unit list has no rule for analyses of versions 1 to 3.
- `policy-summary`: no scenario for runs saved with three steps.
- `speaker-identification`: no scenario for speakers of the earlier automatic split.
- `transcript-source`: the requirement about runs saved before the source form is removed.

These deltas are written against the requirements as they are after the changes `link-replies-with-haiku` and `rerun-reply-passes` (not archived yet, already in the code). Archive those two changes first.

## Impact

- Code: `src/lib/shared/segment.ts`, `src/lib/shared/types.ts`, `src/lib/shared/label-edits.ts`, `src/lib/shared/publish.ts`, `src/lib/server/analysis.ts`, `src/lib/server/publish.ts`, `src/lib/server/summary-job.ts`, the corrections route, `src/lib/client/app.svelte.ts`, `src/lib/client/util.ts`, `src/public/lib/adapt.ts`, `Transcript`, `SpeakersStep`, and the components that showed `display` (`SentenceList`, `AttackDetails`, the explore modes and article, the public stage).
- Data: no change to the files of new runs (`analysis.json` still records `units: 4` and the grouping). Runs saved with units versions 1 to 3, without a grouping, without turn points or with Jev probabilities may show less or fail to open; published bundles with `display` text show the plain text. The owner makes a new run or publishes again.
- External: none. No request is added or removed for new runs.
- Tests: the old-run e2e file and the unit tests of old formats are removed; tests that used an old format as a shortcut use the current format.
- Docs: AGENT.md.
