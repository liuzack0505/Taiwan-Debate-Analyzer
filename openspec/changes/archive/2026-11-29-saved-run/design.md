## Context

See proposal.md for the reasons. Today's code:

- **The unit rebuild (server).** `buildItems({ transcript, speakers, groups, minChars, contextBefore, contextAfter })` in `analysis.ts` does three things in order:
  1. `markTrimmed(cues, segments)`, then each cue's speaker with skipped cues as `'trimmed'`;
  2. `buildSentences(cues, who, { version: 4, groups, minChars })`;
  3. the classification items (candidate units with context) and the fingerprint (sha1 of `[id, speaker, text]`).
  `savedBuild(a)` reads `minChars` and context from `analysis.settings`.
- **The unit rebuild (page).** `currentSentences()` repeats steps 1–2 from live state (`this.cues`, `analysisSpeakers()`, `unitOpts()`), where `unitOpts()` uses the loaded `groups` and `analysisMinChars ?? unitsFile.minUnitChars ?? config ?? 10`.
- **The import cycle.** `units.ts` imports `buildItems` only for steps 1 and 2 plus the speaker names; `analysis.ts` imports `currentTurns`, `groupsFrom` and `unitsOf` from `units.ts`.
- **The same guard twice.** `summary-job.ts` and `publish.ts` both check `analysis done && a && a.complete !== false && transcript && speakers`, then call `buildItems(... groups: a.groups, ...savedBuild(a))`.
- **Effective labels in three places.** `withEdits(labels, edits)` plus `overrides.get(id) ?? label.function` appear in `summary-job.ts`, `shared/publish.ts` and the page's `viewLabels` / `eff`.
- **The analysis file.** The job's `body(complete)` writes `candidates, labels, overrides, edits, meta, complete, fingerprint, units: 4, settings, groups, split?, links, points?`. `candidates` and `units` have no reader (checked with grep). The override route merges `overrides` / `edits`, and `exchanges` mode empties `links` / `points` in `prepare`.
- **The sample route** writes `{ model: 'sample', tier: null, candidates, moderator: null, segments: [], speakers, trimmedSeconds: 0, usedMeta: false, meta: null }`. It has no `marks`, which is why `mergeSuggestedMarks` falls back to `marksFromSpeakers`.

## Goals / Non-Goals

**Goals:**
- One place where the analysed units are built from saved files, used by the server and the page.
- Every reader and writer of a run file sees one type per file.
- A test that a loaded analysis shows exactly the units it labelled.

**Non-Goals:**
- No runtime validation of saved files.
- No change to the unit algorithm (`buildSentences`), the fingerprint formula, the bundle format or any request or response.
- The step-3 preview in `UnitsStep.svelte` (units from `units.json`, not from an analysis) and the page's pre-analysis estimate (`analyzeInfo`, version 3) stay as they are.
- Moving AppState's other state into modules is candidate 6. Giving components one `AnalysisView` is candidate 5.

## Decisions

### 1. A pure shared module; files stay in `runs.ts`

`src/lib/shared/saved-run.ts` imports only from `shared/`, so the page bundle can use it and `public-build.test` stays green. File reads, writes, locks and the `owner` rule stay in `runs.ts`.

- **Alternative:** a server-only module with an HTTP shape for the page. Rejected, because the page would again need its own rebuild, which is the duplication this change removes.

### 2. The types

All of these live in `saved-run.ts`:

```ts
export interface TranscriptFile { videoId?: string; title?: string | null; lang?: string; auto?: boolean; via?: string; cues: Cue[]; voices?: VoiceSegment[] }
export interface SpeakersFile {          // one shape: manual runs and the sample
  manual?: true; model?: string; tier: number | null;
  candidates: Candidate[]; moderator: string | null;
  marks: Mark[]; segments: Segment[]; speakers: SpeakerId[];
  sections?: Section[]; trimmedSeconds: number; usedMeta: boolean;
  meta: { title: string; description: string } | null; modelCost?: number;
}
export interface AnalysisSettings { /* moved unchanged from analysis.ts */ }
export interface UnitSplitInfo { turns: number; fallback: number; model: string | null }   // the saved `split`
export interface AnalysisMeta { mode: string; model?: string; tokens: number; at?: string; exchangeModel: string | null; modelCost: number; exchangeFailed: FailedTurn[] }
export interface AnalysisFile {
  labels: [string, Label][]; overrides: [string, string][]; edits: Record<string, LabelEdit>;
  meta: AnalysisMeta; complete: boolean; fingerprint: string;
  settings: AnalysisSettings; groups: number[]; split?: UnitSplitInfo;
  links: [string, UnitLink][]; points?: Point[];
}
export interface StageFiles { transcript: TranscriptFile; speakers: SpeakersFile; units: UnitsFile; analysis: AnalysisFile; summary: SummaryFile }
export type SavedRun = { run: Run; reference: string | null } & { [S in StageName]: StageFiles[S] | null };
```

- `assignment.ts`'s `SpeakersData` becomes `SpeakersFile`, and the old `SpeakersFile` in `analysis.ts` is deleted.
- `FailedTurn` moves into the module.
- `UnitsFile` stays in `shared/units.ts` and is re-exported.
- The fields mark what is optional today. For example, `overrides` and `edits` are always written, so they are required (this fixes bug g from the research).
- **Alternative:** a zod schema per file. Rejected (decision 2 with the owner): only this app writes the files, and parse errors would add new failure paths.

### 3. The functions

```ts
speakerCues(transcript: TranscriptFile, speakers: Pick<SpeakersFile, 'speakers' | 'segments'>): { cues: Cue[]; who: SpeakerId[] }
unitsAsAnalysed(saved: { transcript: TranscriptFile; speakers: SpeakersFile; analysis: Pick<AnalysisFile, 'groups' | 'settings'> }): Sentence[]
effectiveLabels(a: Pick<AnalysisFile, 'labels' | 'overrides' | 'edits'>): { labels: Map<string, Label>; fn: (id: string) => string | undefined }
analysedRun(saved: SavedRun): (SavedRun & { transcript: TranscriptFile; speakers: SpeakersFile; analysis: AnalysisFile }) | null
```

- **`unitsAsAnalysed`** is `buildSentences(speakerCues(...).cues, who, { version: 4, groups, minChars: settings.minUnitChars })`.
- **`buildItems` in `analysis.ts`** keeps its signature for the analysis job, which has no saved analysis yet: it passes the planned `groups` and `minChars`. It calls the same two steps through a shared `analysedUnits({ cues, who, groups, minChars })` that `unitsAsAnalysed` also uses. So there is one rebuild with two entry points, one for saved and one for planned input.
- **`savedBuild`** is deleted. `summary-job.ts` and `publish.ts` call `unitsAsAnalysed(ok)`. The summary job needs no context lines, so it no longer builds items.
- **`effectiveLabels`** is used by `summary-job.ts` and `shared/publish.ts`. On the page, `viewLabels` / `eff` stay as reactive `$derived` values over the SvelteMaps. They call `withEdits` and use the same `overrides ?? function` rule, and a test checks them against `effectiveLabels` for one fixture.
  - **Alternative:** have the page call `effectiveLabels` on every change. Rejected: it rebuilds Maps from arrays on each override, and candidate 5 owns the page's view anyway.
- **`analysedRun`** replaces the guards in `summary-job.ts` and `publish.ts`. They keep their own error texts (「請先完成分析」, 「分析還沒做完，不能發佈」).

### 4. The cycle goes

- `currentTurns` uses `speakerCues` plus `candidateLabels` for the names.
- `candidateLabels` moves from `analysis.ts` to `shared/candidates.ts`, and `analysis.ts` re-exports it so callers keep working.
- `units.ts` then imports nothing from `analysis.ts`.
- A test lists the server imports and checks that there is no cycle. The scratchpad `cycles.mjs` from the review is the model; it is written into the test.

### 5. Typed writes

```ts
updateStageFile<S extends StageName>(id, stage: S, fn: (cur: StageFiles[S] | null) => StageFiles[S] | undefined | Promise<…>, opts?): Promise<StageFiles[S] | null>
completeStage<S extends StageName>(id, stage: S, data: StageFiles[S], extra?)
```

- `startJob` becomes generic in the stage, so `job.save` / `job.finish` take that stage's file.
- The analysis job's `body()` returns `AnalysisFile` and no longer writes `candidates` or `units`.
- The override route's merge is typed.
- `getRun()` returns `SavedRun`, with `FullRun` kept as an alias until the last caller moves, then deleted.

### 6. One speakers shape for the sample

- The sample route builds its file with `assignment({ candidates, marks: marksFromSpeakers(speakers, noSkips), cues })` and saves it with `model: 'sample'`, so it has `marks`, `segments` and the same fields as a manual run.
- `mergeSuggestedMarks` then reads `saved.marks` only.
- The page still treats the sample as fixed (`fixedSpeakers` from `speakers.speakers`), so nothing visible changes.
- **Check:** the sample's segments now come from marks instead of `[]`. They have no skip, so `markTrimmed` changes nothing and the units and fingerprint stay the same. A test checks this against the e2e sample.

### 7. The page uses the loaded files

- `applyAnalysis(g: SavedRun)` replaces `applyAnalysis(a: any)`, and its units come from `unitsAsAnalysed(g)`, not from `currentSentences()`.
- `openRun` and the analysis job's `onDone` both have the full `g`, so the call sites change only their argument.
- `FullRun` in `app.svelte.ts`, and `LoadedRun` and `StartBody` in `step-job.svelte.ts`, become `SavedRun`.
- The routes' `+page.ts` cast to `SavedRun`.
- `currentSentences()` stays for the pre-analysis estimate only.

### 8. Tests

- **`test/saved-run.test.ts`:**
  - `speakerCues` marks skipped cues as `'trimmed'`;
  - `unitsAsAnalysed` equals the units the analysis job classified (run a mock analysis, compare ids, speakers and texts with `buildItems(...).sents`);
  - `effectiveLabels` applies an edit and an override;
  - `analysedRun` returns null for a missing transcript, a running analysis and `complete: false`.
- **The page test** (`test/components/app-fixes.test.ts` style): load a saved analysis whose speaker state differs from the page's live state, and check that `app.sentences` ids, speakers and texts equal `unitsAsAnalysed(g)` and that every label id is a unit.
- **`test/helpers/saved-run.ts`:** `analysisFile(over?)`, `speakersFile(over?)` and `savedRun(over?)` with valid defaults. They replace hand-built objects in `summary-job`, `runs`, `units-v4`, `one-running-stage`, `analysis` and the component tests that build runs.

## Risks / Trade-offs

- [The page's units now come from `g`, not from live state. If they ever differed, the page would show different units than before] → They should be equal when an analysis is loaded, because `openRun` sets the live state from the same `g`. The new page test checks this, and the e2e suite (70 tests) covers loading and analysing.
- [The typed `updateStageFile` callbacks may reveal places that write partial files today (e.g. a test literal)] → Fix each at the type error. Production writers already write the full shapes (checked: job `body()`, override merge, `prepare`, `assignment`).
- [Old `analysis.json` files keep `candidates` and `units`] → Reading ignores extra keys, which is allowed by the no-compat rule since no code is needed for them.
- [Old sample runs' `speakers.json` have no `marks`; `mergeSuggestedMarks` would get `undefined`] → Suggestions are not offered for the sample (`fixedSpeakers`), and the no-compat rule says old runs need no code. Check whether the suggest route accepts the sample; if it does, refuse it with 403 like rediscover.

## Migration Plan

No data migration. The changes land in task order, and each step keeps every test green. Rollback is a revert of the commit.
