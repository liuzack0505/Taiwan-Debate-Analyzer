// 全部放在 globalThis 上的同一個物件：開發模式下 Vite 改了檔案會重新載入伺服器的模組，
// 新的模組拿到的還是同一份狀態，所以進行中的工作、它的進度和每筆分析的寫入佇列都不會不見或重複。
import type { Progress, StageName } from '#lib/definition/type/run.ts';

export interface LiveProgress {
  stage: StageName;
  progress: Progress | null | undefined;
}

export interface Job {
  abort: AbortController;
}

export interface StageJobEntry extends Job {
  stage: StageName;
}

export interface ServerState {
  locks: Map<string, Promise<unknown>>;
  live: Map<string, LiveProgress>;
  stageJobs: Map<string, StageJobEntry>;
  requestJobs: Map<string, Job>;
  metaCache: Map<string, { at: number; meta: { title: string; description: string } }>;
  /** 分析編號不會重複用，所以只增不減 */
  deleted: Set<string>;
  recovered: boolean;
}

const g = globalThis as typeof globalThis & { __debateState?: ServerState };

const fresh = (): ServerState => ({
  locks: new Map(),
  live: new Map(),
  stageJobs: new Map(),
  requestJobs: new Map(),
  metaCache: new Map(),
  deleted: new Set(),
  recovered: false,
});

// 開發模式下，伺服器的模組重新載入時，globalThis 上可能還留著「舊版程式」建立的狀態（例如少了後來新增的欄位）。
// 所以每次載入都把缺的欄位補上，已經有的（進行中的工作、寫入佇列）照舊沿用
export const state: ServerState = (g.__debateState ??= fresh());
for (const [key, value] of Object.entries(fresh()))
  if (!(key in state)) (state as unknown as Record<string, unknown>)[key] = value;
