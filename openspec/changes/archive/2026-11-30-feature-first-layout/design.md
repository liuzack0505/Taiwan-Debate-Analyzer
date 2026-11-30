## Context

Decided with the owner in a grilling session on 2026-11-30, after the layer-first layout (a2b5998..a29ae50) was built and reviewed. SvelteKit's server-only check covers `src/lib/server/**`, which stays where it is, so the backend keeps that protection.

## Decisions

1. **Areas:** `server/`, `definition/`, `rule/`, `web/` under `src/lib`. `src/public` (the public site, a separate build) and `src/routes` stay as they are.
2. **`definition/` vs `rule/`:** a file goes where most of its content goes. Pure shapes and names go to `definition/`; files with shapes and the functions that build them (`saved-run`, `publish`) go to `rule/`.
3. **`types.ts` is split by subject:** `cue.ts` (Cue, VoiceSegment), `speaker.ts` (SpeakerId, Mark, Candidate, Segment), `unit.ts` (Sentence, Label, RecheckField, ReplyLink, UnitLink, Point), `run.ts` (StageName, StageStatus, StageState, SourceKind, RunSource, Run, Progress), `summary.ts` (SummaryIdea, SummaryDirection, SummaryCandidate, SummaryFile). Each importer imports from the files that hold its names.
4. **`web/` = page → feature → layer.** Pages: `main` (home), `workspace` (one run: `frame/` for the shell of every step, then `source/`, `speakers/`, `units/`, `analysis/`, `summary/`; `/new` is the workspace's step 1 before the run exists), `explore`, `setting`. `web/shared/` holds what two or more pages use. The `web/` root holds what every page uses (`AppState`, catalog, step jobs, context, util, site header, `app.css`).
5. **Levels only when they split something:** feature folders only on a page with several features; layer folders (`components/` for `.svelte`, `states/` for `.svelte.ts` classes with `$state`, `utils/` for plain functions) only in a feature with several layers.
6. **Names:** area folders singular, layer folders plural. File names stay unique in the repository except the existing pair `server/analysis/exchanges.ts` and `rule/exchanges.ts`. Renamed: `speakers.ts` → `speaker-marks.ts`, `analysis.ts` → `analysis-job.ts`, `explore.ts` → `explore-layout.ts`, `labels.ts` → `label.ts`. Components keep their names.
7. **Tests:** `test/server/<step>/`, `test/definition/`, `test/rule/`, `test/web/<page>/<feature>/` (no layer folders), `test/public/`. A test goes by the module named in its header, not by its setup imports. HTTP tests (`test/helpers/app.ts`) and tests across areas stay at `test/`; tests across features of the frontend stay at the `test/web/` level they span. Vitest: jsdom for `test/web/**` and `test/public/**`, Node for the rest.
8. **Delivery:** reset locally to 444e286, one commit per step with all checks, one force push at the end.

## Risks / Trade-offs

- A rewritten branch: the 11 layer-first commits leave `origin/refactor`.
- About 150 files move; the `types.ts` split touches about 60 importers. Checks after each commit: `npm run check`, all Vitest, all e2e, the bundle snapshot.
- `app.css` placement (`web/app.css`) was not discussed; it is the only frontend file outside the agreed groups.

## Source moves (`src/lib/`)

`server/` core files not listed stay where they are. `shared/types.ts` is split as in decision 3; `server/youtube.ts` is removed.

| From | To |
|---|---|
| `client/analysis-view.ts` | `web/shared/utils/analysis-view.ts` |
| `client/app.svelte.ts` | `web/app.svelte.ts` |
| `client/assignment.svelte.ts` | `web/workspace/speakers/states/assignment.svelte.ts` |
| `client/catalog.svelte.ts` | `web/catalog.svelte.ts` |
| `client/context.ts` | `web/context.ts` |
| `client/debounced-save.svelte.ts` | `web/debounced-save.svelte.ts` |
| `client/double-tap.ts` | `web/explore/utils/double-tap.ts` |
| `client/explore-camera.svelte.ts` | `web/explore/states/explore-camera.svelte.ts` |
| `client/explore-controller.svelte.ts` | `web/explore/states/explore-controller.svelte.ts` |
| `client/export.ts` | `web/workspace/analysis/utils/export.ts` |
| `client/new-run.svelte.ts` | `web/workspace/source/states/new-run.svelte.ts` |
| `client/results.svelte.ts` | `web/workspace/analysis/states/results.svelte.ts` |
| `client/rowdrag.svelte.ts` | `web/workspace/source/states/rowdrag.svelte.ts` |
| `client/step-info.ts` | `web/step-info.ts` |
| `client/step-job.svelte.ts` | `web/step-job.svelte.ts` |
| `client/util.ts` | `web/util.ts` |
| `components/AnalysisPanel.svelte` | `web/workspace/analysis/components/AnalysisPanel.svelte` |
| `components/AttackDetails.svelte` | `web/shared/components/AttackDetails.svelte` |
| `components/AttackMatrix.svelte` | `web/shared/components/AttackMatrix.svelte` |
| `components/Badge.svelte` | `web/shared/components/Badge.svelte` |
| `components/CandidateEditor.svelte` | `web/workspace/source/components/CandidateEditor.svelte` |
| `components/CollectionList.svelte` | `web/main/CollectionList.svelte` |
| `components/Composition.svelte` | `web/shared/components/Composition.svelte` |
| `components/EditConfirm.svelte` | `web/workspace/speakers/components/EditConfirm.svelte` |
| `components/HomeForm.svelte` | `web/main/HomeForm.svelte` |
| `components/HowSteps.svelte` | `web/main/HowSteps.svelte` |
| `components/Player.svelte` | `web/explore/components/Player.svelte` |
| `components/PointsTab.svelte` | `web/workspace/analysis/components/PointsTab.svelte` |
| `components/PolicySummary.svelte` | `web/shared/components/PolicySummary.svelte` |
| `components/PublishControl.svelte` | `web/workspace/analysis/components/PublishControl.svelte` |
| `components/RepliedUnits.svelte` | `web/shared/components/RepliedUnits.svelte` |
| `components/Results.svelte` | `web/workspace/analysis/components/Results.svelte` |
| `components/RunTile.svelte` | `web/main/RunTile.svelte` |
| `components/RunTiles.svelte` | `web/main/RunTiles.svelte` |
| `components/SavedCandidates.svelte` | `web/workspace/source/components/SavedCandidates.svelte` |
| `components/SectionBand.svelte` | `web/workspace/speakers/components/SectionBand.svelte` |
| `components/SentenceList.svelte` | `web/workspace/analysis/components/SentenceList.svelte` |
| `components/SettingsPage.svelte` | `web/setting/SettingsPage.svelte` |
| `components/SiteHeader.svelte` | `web/SiteHeader.svelte` |
| `components/SourceStep.svelte` | `web/workspace/source/components/SourceStep.svelte` |
| `components/SpeakersStep.svelte` | `web/workspace/speakers/components/SpeakersStep.svelte` |
| `components/Stats.svelte` | `web/shared/components/Stats.svelte` |
| `components/StepBanner.svelte` | `web/workspace/frame/StepBanner.svelte` |
| `components/StepHead.svelte` | `web/workspace/frame/StepHead.svelte` |
| `components/StepProgress.svelte` | `web/workspace/frame/StepProgress.svelte` |
| `components/SummaryStep.svelte` | `web/workspace/summary/SummaryStep.svelte` |
| `components/Thumb.svelte` | `web/workspace/source/components/Thumb.svelte` |
| `components/TrackGraph.svelte` | `web/shared/components/TrackGraph.svelte` |
| `components/Transcript.svelte` | `web/workspace/speakers/components/Transcript.svelte` |
| `components/TurnChecks.svelte` | `web/workspace/speakers/components/TurnChecks.svelte` |
| `components/TurnMenu.svelte` | `web/workspace/speakers/components/TurnMenu.svelte` |
| `components/UnitsStep.svelte` | `web/workspace/units/UnitsStep.svelte` |
| `components/Workspace.svelte` | `web/workspace/frame/Workspace.svelte` |
| `components/explore/AttackMode.svelte` | `web/explore/components/AttackMode.svelte` |
| `components/explore/ChainMode.svelte` | `web/explore/components/ChainMode.svelte` |
| `components/explore/ConclusionMode.svelte` | `web/explore/components/ConclusionMode.svelte` |
| `components/explore/ExploreArticle.svelte` | `web/explore/components/ExploreArticle.svelte` |
| `components/explore/ExploreCanvas.svelte` | `web/explore/components/ExploreCanvas.svelte` |
| `components/explore/ExploreMinimap.svelte` | `web/explore/components/ExploreMinimap.svelte` |
| `components/explore/ExplorePage.svelte` | `web/explore/components/ExplorePage.svelte` |
| `components/explore/ExplorePanel.svelte` | `web/explore/components/ExplorePanel.svelte` |
| `components/explore/Switcher.svelte` | `web/explore/components/Switcher.svelte` |
| `server/align.ts` | `server/transcript/align.ts` |
| `server/analysis.ts` | `server/analysis/analysis-job.ts` |
| `server/assignment.ts` | `server/speakers/assignment.ts` |
| `server/cloud-asr.ts` | `server/transcript/cloud-asr.ts` |
| `server/cues.ts` | `server/transcript/cues.ts` |
| `server/discussion-points.ts` | `server/analysis/discussion-points.ts` |
| `server/exchanges.ts` | `server/analysis/exchanges.ts` |
| `server/innertube.ts` | `server/youtube/innertube.ts` |
| `server/jev.ts` | `server/analysis/jev.ts` |
| `server/mock.ts` | `server/analysis/mock.ts` |
| `server/questions.ts` | `server/analysis/questions.ts` |
| `server/recheck.ts` | `server/analysis/recheck.ts` |
| `server/source.ts` | `server/transcript/source.ts` |
| `server/speakers-stage.ts` | `server/speakers/speakers-stage.ts` |
| `server/speakers.ts` | `server/speakers/speaker-marks.ts` |
| `server/transcription.ts` | `server/transcript/transcription.ts` |
| `server/turn-names.ts` | `server/speakers/turn-names.ts` |
| `server/videometa.ts` | `server/youtube/videometa.ts` |
| `server/voices.ts` | `server/speakers/voices.ts` |
| `server/ytdlp.ts` | `server/youtube/ytdlp.ts` |
| `shared/attacks.ts` | `rule/attacks.ts` |
| `shared/camera.ts` | `web/explore/utils/camera.ts` |
| `shared/candidates.ts` | `rule/candidates.ts` |
| `shared/collections.ts` | `rule/collections.ts` |
| `shared/estimates.ts` | `rule/estimates.ts` |
| `shared/exchanges.ts` | `rule/exchanges.ts` |
| `shared/explore.ts` | `web/explore/utils/explore-layout.ts` |
| `shared/label-edits.ts` | `rule/label-edits.ts` |
| `shared/labels.ts` | `definition/label.ts` |
| `shared/policy.ts` | `rule/policy.ts` |
| `shared/publish.ts` | `rule/publish.ts` |
| `shared/saved-run.ts` | `rule/saved-run.ts` |
| `shared/segment.ts` | `rule/segment.ts` |
| `shared/selection.ts` | `web/shared/utils/selection.ts` |
| `shared/stages.ts` | `definition/stages.ts` |
| `shared/text.ts` | `rule/text.ts` |
| `shared/track-graph.ts` | `web/shared/utils/track-graph.ts` |
| `shared/turn-order.ts` | `rule/turn-order.ts` |
| `shared/turns.ts` | `rule/turns.ts` |
| `shared/units.ts` | `rule/units.ts` |
| `shared/youtube.ts` | `rule/youtube.ts` |
| `styles/app.css` | `web/app.css` |

## Test moves (from the layout at 444e286, as reviewed on the layer-first branch)

- `test/server/**`, `test/public/**` and the HTTP tests at `test/` keep the places they had after review.
- To `test/rule/`: attacks, candidates, estimates, exchanges, label-edits, policy, publish, reference, saved-run, segment, text, turn-order, turns, unit-plan, units-v3, units-v4, youtube.
- To `test/web/`: app-fixes, app-jobs, app-saved-run, app-saves, app-stages, app-steps, catalog, debounced-save, step-info, step-job, steps, site-header, style-contrast; and the cross tests read-only, speaker-names.
- To `test/web/shared/`: analysis-view, unit-card, selection, track-graph, policy-summary, attack-details.
- To `test/web/main/`: home. To `test/web/setting/`: settings-page.
- To `test/web/workspace/`: step-heads (all steps). `frame/`: step-banner. `source/`: new-page, new-run. `speakers/`: assignment, section-band. `units/`: units-step. `analysis/`: export, results, points-tab, publish-control, results-tabs, sentence-details.
- To `test/web/explore/`: camera, explore-layout, explore-camera, explore-controller, explore-chain-review, explore-panel.

## Follow-up after the review (2026-11-30)

A placement check and a two-axis review found rows of the move table that broke decisions 2 and 4. They were corrected after the archive:

- `rule/attacks.ts` → `web/shared/utils/attacks.ts`, `rule/estimates.ts` → `web/estimates.ts`, `rule/turn-order.ts` → `web/workspace/speakers/utils/turn-order.ts`: no backend code uses them.
- `web/explore/components/Player.svelte` → `web/shared/components/`: the speakers step uses it too.
- `web/explore/utils/camera.ts` → `web/shared/utils/`: `web/shared/utils/track-graph.ts` imports it.
- Their tests follow; `units-step.test.ts` stays at `test/web/workspace/` because it covers two features.
- Renamed to remove repeated names: `server/units.ts` → `units-job.ts`, `server/analysis/exchanges.ts` → `exchange-pass.ts`; `rowdrag.svelte.ts` → `row-drag.svelte.ts`.
- `StageName` comes from `STAGES`; the Vitest projects are named `node` and `jsdom`.
- Renamed so source file names are unique: `server/collections.ts` → `collection-store.ts` (its test too), `server/publish.ts` → `publish-store.ts`, `server/speakers/assignment.ts` → `assignment-save.ts` (it checks the speaker marks and saves `speakers.json`).
- Source file names are now unique (SvelteKit route files aside), so the exception in decision 6 for the `exchanges.ts` pair no longer applies. There are no tests of `definition/`, so the `test/definition/` folder of decision 7 does not exist yet.
- AGENT.md: the duplicate-name sentence, the files named for `centerColumn` and `unitCard`, the `test/definition/` mention, and the paths that named old files (`publish.ts`, `collections.ts`, `units.ts`, `exchanges.ts`) now match the tree. Its File map also says that `rule/` holds only code both sides use, and when a file goes to `web/shared/` or the `web/` root.
