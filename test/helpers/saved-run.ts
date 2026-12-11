// 測試用的存檔：合法的預設值（分析、講者、摘要），和「這些檔案都在」的讀法。
// 這個檔案不載入 runs.ts（測試要先設好 DATA_DIR 才載入它）
import type { AnalysisFile, SavedRun, SpeakersFile, StageFiles } from '#lib/rule/saved-run.ts';
import type { Run, StageName, StageStatus } from '#lib/definition/type/run.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';

/** 測試讀到的一筆：測試自己知道哪些檔案在，所以當成都在 */
export type FullRun = Omit<SavedRun, StageName> & { [S in StageName]: StageFiles[S] };
export const full = (g: SavedRun): FullRun => g as FullRun;

export const settings = (over: Partial<AnalysisFile['settings']> = {}): AnalysisFile['settings'] => ({
  jevModel: 'mock',
  concurrency: 1,
  batch: 10,
  contextBefore: 4,
  contextAfter: 1,
  minUnitChars: 10,
  exchangeModel: null,
  exchangeConcurrency: 1,
  lowConfidence: 0.6,
  recheckModel: null,
  ...over,
});

export function analysisFile(over: Partial<AnalysisFile> = {}): AnalysisFile {
  return {
    labels: [],
    overrides: [],
    edits: {},
    meta: { mode: 'mock', tokens: 0, exchangeModel: null, modelCost: 0, exchangeFailed: [] },
    complete: true,
    fingerprint: '',
    settings: settings(),
    groups: [],
    links: [],
    ...over,
  };
}

export function speakersFile(over: Partial<SpeakersFile> = {}): SpeakersFile {
  return {
    manual: true,
    tier: null,
    candidates: [],
    moderator: null,
    marks: [],
    segments: [],
    speakers: [],
    trimmedSeconds: 0,
    usedMeta: false,
    meta: null,
    ...over,
  };
}

export const summaryFile = (over: Partial<SummaryFile> = {}): SummaryFile => ({
  model: 'fake',
  at: 'x',
  candidates: [],
  ...over,
});

/** 只測檔案怎麼存（內容不重要）的測試：任意內容都能寫、讀出來不檢查形狀 */
export interface LooseStore {
  completeStage(id: string, stage: StageName, data: unknown, extra?: object): Promise<Run>;
  updateStageFile(id: string, stage: StageName, fn: (cur: any) => unknown, opts?: object): Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  getRun(id: string): Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}
export const loose = (store: object): LooseStore => store as LooseStore;

/** 一筆讀到的分析（沒給的檔案是 null）；stages 給每一步的狀態，沒給的是 done */
export function savedRunOf(
  files: Partial<{ [S in StageName]: StageFiles[S] | null }>,
  stages: Partial<Record<StageName, StageStatus>> = {},
  id = 'r1',
): SavedRun {
  const all: StageName[] = ['transcript', 'speakers', 'units', 'analysis', 'summary'];
  const run: Run = {
    version: 1,
    id,
    createdAt: 'x',
    updatedAt: 'x',
    source: { kind: 'youtube', videoId: 'v' },
    candidates: [],
    stages: Object.fromEntries(all.map((s) => [s, { status: stages[s] ?? 'done' }])) as Run['stages'],
  };
  return {
    run,
    reference: null,
    transcript: null,
    speakers: null,
    units: null,
    analysis: null,
    summary: null,
    ...files,
  };
}
