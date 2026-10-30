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
  /** 進行中的轉錄（transcription.ts） */
  transcriptionJobs: Map<string, Job>;
  /** 影片標題與說明（videometa.ts） */
  metaCache: Map<string, { at: number; meta: { title: string; description: string } }>;
  /** 啟動時把中斷的步驟標成失敗，每個行程只做一次 */
  recovered: boolean;
}

const g = globalThis as typeof globalThis & { __debateState?: ServerState };

export const state: ServerState = (g.__debateState ??= {
  locks: new Map(),
  live: new Map(),
  analysisJobs: new Map(),
  transcriptionJobs: new Map(),
  metaCache: new Map(),
  recovered: false,
});
