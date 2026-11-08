// 伺服器記憶體裡的狀態，全部放在 globalThis 上的同一個物件：開發模式下 Vite 改了檔案會重新載入伺服器的模組，
// 新的模組拿到的還是同一份狀態，所以進行中的工作、它的進度和每筆分析的寫入佇列都不會不見或重複。
// 正式執行時只有一個行程，這個物件只會建立一次。
import type { Progress, StageName } from '../shared/types.ts';

export interface LiveProgress {
  stage: StageName;
  progress: Progress | null | undefined;
}

export interface Job {
  abort: AbortController;
}

export interface ServerState {
  /** 每筆分析的寫入佇列（runs.ts） */
  locks: Map<string, Promise<unknown>>;
  /** 進行中步驟的進度（runs.ts），不寫進檔案 */
  live: Map<string, LiveProgress>;
  /** 進行中的 Jev 分析（analysis.ts） */
  analysisJobs: Map<string, Job>;
  /** 進行中的政見摘要（summary-job.ts） */
  summaryJobs: Map<string, Job>;
  /** 進行中的切分單位（units.ts） */
  unitJobs: Map<string, Job>;
  /** 進行中的轉錄（transcription.ts） */
  transcriptionJobs: Map<string, Job>;
  /** 進行中的講者模型建議（speaker-jobs.ts）：只有按「取消」才停，網頁關掉不停 */
  speakerJobs: Map<string, Job>;
  /** 影片標題與說明（videometa.ts） */
  metaCache: Map<string, { at: number; meta: { title: string; description: string } }>;
  /** 刪除了的分析：之後的寫入一律拒絕（被停下的工作不會再寫、也不會把資料夾建回來）。分析編號不會重複用，所以只增不減 */
  deleted: Set<string>;
  /** 啟動時把中斷的步驟標成失敗，每個行程只做一次 */
  recovered: boolean;
}

const g = globalThis as typeof globalThis & { __debateState?: ServerState };

const fresh = (): ServerState => ({
  locks: new Map(),
  live: new Map(),
  analysisJobs: new Map(),
  summaryJobs: new Map(),
  unitJobs: new Map(),
  transcriptionJobs: new Map(),
  speakerJobs: new Map(),
  metaCache: new Map(),
  deleted: new Set(),
  recovered: false,
});

// 開發模式下，伺服器的模組重新載入時，globalThis 上可能還留著「舊版程式」建立的狀態（例如少了後來新增的欄位）。
// 所以每次載入都把缺的欄位補上，已經有的（進行中的工作、寫入佇列）照舊沿用
export const state: ServerState = (g.__debateState ??= fresh());
for (const [key, value] of Object.entries(fresh())) if (!(key in state)) (state as unknown as Record<string, unknown>)[key] = value; // 缺的補上，已經有的不動
