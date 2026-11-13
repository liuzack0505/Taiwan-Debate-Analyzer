# Design

## Context

AGENT.md says: "No compatibility code for old runs. ... An old run may break or show less; the owner makes a new run." Before that principle, the app kept every old run working: four unit builders (`buildSentences` versions 1 to 4), the Jev sentence-end probabilities and predicted punctuation of version 2 (`ends`, `marks`, `display`), a conversion of speakers saved by the removed LLM split into turn points (`marksFromSpeakers` on the page), old correction keys that were dropped instead of refused (`LEGACY_KEYS`), the first bundle format on the public site, and an e2e file that writes runs in every old format. This change applies the principle to that code. See proposal.md for why.

The changes `link-replies-with-haiku` and `rerun-reply-passes` are in the working tree and not archived. This change builds on their code. Its spec deltas are written against the requirements as they will be after those two changes: the requirement "The bundle holds only what the public pages show" is taken from the delta of `link-replies-with-haiku`; the other requirements that this change modifies are not touched by those two changes. Archive `link-replies-with-haiku`, then `rerun-reply-passes`, then this change.

The review that asked for this change named some code that no longer exists: `runs.ts` has no special handling of runs saved with three or four steps (only AGENT.md still describes it). `readRun` checks only the record version.

## Goals / Non-Goals

**Goals:**
- Remove the code that exists only to open runs, analyses, corrections and bundles saved by older versions.
- Keep the behaviour and the saved files of new runs the same.
- Remove the tests and spec promises that cover only old formats; keep the tests of current behaviour.
- Make AGENT.md describe the code as it is.

**Non-Goals:**
- A migration of old runs. The owner makes new runs.
- Removing data fields that new runs still write (`corrections`, `units: 4` in `analysis.json`, the `paste` source kind).
- New features or changes to the unit step, the analysis passes or the public pages.

## Decisions

**1. Which unit builders new runs use.**
I traced every call of `buildSentences`:
- The unit step: `splitTurns` in `shared/units.ts` uses version 3 (the starting sentences); `currentTurns` in `server/units.ts` rebuilds the cues and speakers through `buildItems`.
- The analysis, the summary job, publishing, the corrections route and the page (`unitOpts`, `UnitsStep`) use version 4 with the saved grouping.
- Mock mode and runs without an OpenRouter key: the unit step saves one unit per sentence, so the analysis is still version 4. AGENT.md said that mock mode uses version 1; that is no longer true.
- The page uses version 3 for the estimate on the analysis card before an analysis exists. It used version 1 when the transcript had no sentence punctuation; such a transcript cannot start an analysis (409), so version 3 is used always.
- `static/sample.json`, `npm run sample` (`scripts/make-sample.js`) and the public site do not call the builder. `scripts/measure-units.ts` uses versions 3 and 4.
So versions 3 and 4 stay, and versions 1 and 2 go with `END_P`, `UNIT_MIN`, `UNIT_CAP`, the pause and length options (`gap`, `soft`, `hard`), `ends`, `marks` and the `display` text. `version` takes only 3 or 4; the default is `CURRENT_UNITS` (4), which without a grouping gives the same units as version 3.

**2. The analysis reads only version 4.**
`buildItems` takes the grouping and always builds version 4. The job always runs the reply passes and always saves `units: 4`, `groups`, `sections`, the host acts, links, judgments and follow-ups, and the link meta (the same fields in the same order as before for new runs). `startAnalysis`: restart takes the grouping from the unit step; continue and `replies` take the saved grouping and are refused (409) when the analysis has none. The special cases for version 2 without probabilities and for a version 4 analysis without a grouping are removed; a continue now always compares the fingerprint.
*Kept on purpose:* the refusal of a restart for a transcript without sentence punctuation (a new transcript can still lack punctuation), and the guard that sets the unit step back to pending when it is done but a turn has no units (it also protects against a speaker change between the steps).

**3. The page state.**
`AppState` loses `units`, `ends` and `marks`. `groups` is the analysis grouping (null before an analysis); `unitOpts` gives version 4 with it, else version 3. `canRedoReplies` and `repliesStale` checked `units === 4`; they now check that the analysis has units (`sentences.length > 0`) and every label, which is the same for new runs. The transcript no longer shows the predicted punctuation of version 2 (`punct`).

**4. Turn points.**
The page reads `marks` from `speakers.json` as saved; it no longer converts speakers saved without turn points. Every save path of a new run that is not a sample writes `marks` (`assignment()` in `server/assignment.ts`). A sample run has no `marks` and the page ignores them (`fixedSpeakers`).
*Kept on purpose:* `marksFromSpeakers` and its use in `mergeSuggestedMarks` on the server. Sample runs store speakers without marks, and `POST /api/runs/:id/speakers/suggest` accepts a sample run, so the fallback serves a current kind of run. Tests also use the function to make marks.

**5. Corrections.**
`LEGACY_KEYS` goes: `parseEdits` refuses a correction with `hasEvidence` like any unknown field (400 from `PUT /api/runs/:id/overrides`). The page never sends it.
*Kept on purpose:* `trimJudgment` keeps a user judgment when the model has none, because the user can judge a question that the model did not judge in a new run.

**6. Public site.**
`toView` reads every bundle as the current format: no version checks. `display` is removed from the bundle and the adapter. `hasExchanges` stays: it depends on the data (the bundle has sections), not on the version. `buildBundle` still adds sections and judgments only when the analysis has reply links; for a new analysis it always has them, and the rule also serves test bundles without exchanges. The second fixture bundle of `test/helpers/examples.ts` was a version 1 bundle; it is now a current bundle without exchanges, so the public tests still cover a page with no exchanges panel.

**7. Smaller leftovers.**
`VIA_LABEL.whisper` (the source label of the removed local transcription) goes. Comments that describe old versions are rewritten.
*Kept on purpose (not old-run code, or out of scope):*
- `corrections`, `applyCorrections` and `cue.orig`: only the removed LLM split made name corrections, but new runs still write `corrections: []` in `speakers.json`, and the corrections are part of the fingerprint input. Removing them changes the file shape and touches the speaker save, the analysis and the page; a later change can do it.
- The `paste` source kind and `PUT /api/runs/:id/transcript`: the API and many tests use them as a generic run.
- `?step=results` reads as the analysis step: an old address, not old run data.
- `a.complete === false` as the partial check, and the optional chaining on `run.stages.<step>`: plain defensive reads, not version branches.
- The messages "沒有分析提問與交叉詰問" (`Exchanges`) and "沒有分析回應鏈" (`ChainMode`): a partial analysis of a new run has no reply links yet.
- The requirements that `rerun-reply-passes` adds say "a version 4 analysis". That stays true; they are not changed.

**8. Tests.**
- Removed: `e2e/old-runs.spec.ts` and `e2e/old-runs-fixtures.ts` (4 tests of old formats); the version 1 and 2 tests of `test/segment.test.ts` (7); the tests of `test/analysis-versions.test.ts` for version 2, version 1, the old evidence fields and the continue of an analysis of an unpunctuated transcript (4, and half of a fifth); the display test of `test/publish.test.ts` (1); the version 1 bundle test of `test/components/public-chain.test.ts` (1).
- Moved: the e2e test "a sample run opens with its fixed speakers and cannot be edited" (a sample run is current) to `e2e/analysis.spec.ts`; it now loads the sample through the home page.
- Changed: tests that used an old format as a shortcut now use the current one (`buildItems` without `units`, the summary job fixtures saved as version 4 with a grouping, the evidence correction is now expected to be refused, the public fixture without exchanges).

**9. Specs.**
Requirements and scenarios that promise that old runs, old analyses or old bundles keep working are removed. OpenSpec 1.14 refuses a MODIFIED requirement that drops a scenario (`validate --strict` and archive both check it), so:
- A requirement that only promised old runs is REMOVED: `reply-chains` "Older analyses show the chains as not analyzed", `transcript-source` "Runs saved before this source form still open".
- A requirement with an old-run scenario whose name still fits new runs is MODIFIED and the scenario gets new text: `app-shell` "Speech act not analyzed" (a unit with no speech act from the model) and `reply-classification` "Not analyzed" (a question the model did not judge).
- A requirement with an old-run scenario whose name cannot fit is REMOVED and ADDED again under a new name without that scenario: `analysis-publishing` (split into "The published bundle holds only what the public pages show" and "The published bundle holds nothing private", to keep each text under 500 characters), `analysis-runs` ("Manual corrections do not replace the analysis and unknown fields are refused"; "A saved analysis keeps its units" and "A new analysis uses version 4 units"), `policy-summary` ("... is made only on request"), `public-site` ("A floating card shows the details of a unit", "Pointing at a unit of a chain shows the whole chain") and `speaker-identification` ("The turn points are saved as they are made").
- The rest is MODIFIED in place: `public-site` "The sentences scroll like a teleprompter in step with the video" and "The analysis page shows the exchanges".
The `analysis-publishing` requirement that is removed is also modified by `link-replies-with-haiku`; its new text here is that change's text without the old scenario. So archive `link-replies-with-haiku` before this change, or its MODIFIED block will not find the requirement. The purpose line of `analysis-runs` still says "four steps"; a purpose is not part of a delta, so it is left for the archive or a later edit.

## Risks / Trade-offs

- [Old runs on the owner's disk stop opening fully] → Accepted by the principle. An analysis without a grouping shows sentences (version 3) and cannot be continued; speakers without turn points have no turn points on the page; a version 2 analysis loses its predicted punctuation. The owner makes a new run.
- [A published bundle with `display` or of version 1] → It shows the plain text, or no exchanges. There is no `examples/` folder in the repository now; the owner can publish again.
- [A real path of new runs depended on removed code] → Each removal was traced to its callers (Decision 1 to 7); `npm run check`, `npm test` and `npm run test:e2e` cover the current paths, and the e2e app runs the built server in mock mode (sample, unit step, analysis, results).

## Open Questions

- Should a later change remove `corrections`, `applyCorrections` and `cue.orig` (Decision 7)?
