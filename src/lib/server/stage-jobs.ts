// 步驟的工作（stage job）：一筆分析在跑的那一步。開始、取消、進度、結束都在這裡，各步驟只給自己的準備和工作。
//
// 順序：標成進行中（有任何步驟在跑就 409，見 runs.ts）→ 登記 → prepare（失敗就標成失敗、取消登記、把錯誤丟回請求）
// → 回應請求，work 在背景繼續 → 做完（job.finish）或失敗（丟錯誤；取消時是「已取消」）→ 取消登記。
// 工作只能透過 job 寫這筆分析：每一次寫入都只在這一步還在跑的時候才寫，所以被重設的步驟不會再把結果寫回去。
import type { StageFiles } from '#lib/rule/saved-run.ts';
import type { Progress, Run, StageName } from '#lib/definition/type/run.ts';
import * as runs from './runs.ts';
import { state } from './state.ts';

const CANCELLED = '已取消';

/** 工作發現自己這一步已經不在跑（job.save 回傳 false）時丟出：結束工作，不記錯誤、不改狀態 */
export class JobStopped extends Error {
  constructor() {
    super('這一步已經被重設');
  }
}

export interface Job<S extends StageName = StageName> {
  readonly signal: AbortSignal;
  /** 讀出這一步的結果檔交給 fn，寫回 fn 的回傳值（undefined 就不寫）。這一步已經不在跑：什麼都不寫，回傳 false */
  save(fn: (cur: StageFiles[S] | null) => StageFiles[S] | undefined): Promise<boolean>;
  /** 進度只放在記憶體，網頁輪詢用 */
  progress(p: Progress | null | undefined): Promise<void>;
  /** 標成做完：有 data 就存成結果檔（同一個鎖裡），沒有就只改狀態。這一步已經不在跑：什麼都不改，回傳 false */
  finish(data?: runs.StageData<S>, extra?: Omit<runs.StageExtra, 'owner'>): Promise<boolean>;
  /** 標成失敗（預期中的失敗，不記錯誤）；工作接著應該結束 */
  fail(message: string): Promise<boolean>;
  /** 刪掉這一步的結果檔 */
  discard(): Promise<void>;
  /** 後面的某一步回到還沒做，結果檔刪掉（例如重新分析時的政見摘要） */
  reset(later: StageName): Promise<void>;
}

export interface JobSpec<S extends StageName> {
  /** 開始前的準備（刪舊結果、寫回要留的結果）：失敗時這一步標成失敗，錯誤丟回請求 */
  prepare?: (job: Job<S>) => Promise<void>;
  /** 背景的工作：最後要呼叫 job.finish 或 job.fail，或丟錯誤 */
  work: (job: Job<S>) => Promise<void>;
  /** 失敗訊息（包括「已取消」）再加上這一步自己的說明 */
  failText?: (message: string) => string;
}

function handle<S extends StageName>(runId: string, stage: S, signal: AbortSignal): Job<S> {
  const owner = { owner: stage };
  return {
    signal,
    save: async (fn) => (await runs.updateStageFile(runId, stage, fn, owner)) !== null,
    progress: (p) => runs.setProgress(runId, stage, p),
    finish: async (data, extra = {}) =>
      (data === undefined
        ? runs.setStage(runId, stage, { status: 'done' }, owner)
        : runs.completeStage(runId, stage, data, { ...extra, ...owner })
      ).then((r) => r !== null),
    fail: async (message) => (await runs.setStage(runId, stage, { status: 'failed', error: message }, owner)) !== null,
    discard: () => runs.discardStageFile(runId, stage, owner),
    reset: async (later) => {
      if (runs.STAGES.indexOf(later) <= runs.STAGES.indexOf(stage)) throw new Error(`只能重設後面的步驟：${later}`);
      await runs.setStage(runId, later, { status: 'pending' }, owner);
      await runs.discardStageFile(runId, later, owner);
    },
  };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 開始 stage 這一步的背景工作。各步驟自己的檢查（400/409）要在呼叫之前做完 */
export async function startJob<S extends StageName>(runId: string, stage: S, spec: JobSpec<S>): Promise<Run> {
  await runs.setStage(runId, stage, { status: 'running' }); // 有任何步驟在跑就 409，不會開第二份工作
  const ac = new AbortController();
  const entry = { stage, abort: ac };
  state.stageJobs.set(runId, entry);
  const job = handle(runId, stage, ac.signal);
  const unregister = () => state.stageJobs.get(runId) === entry && state.stageJobs.delete(runId);
  const failText = (m: string) => (spec.failText ? spec.failText(m) : m);
  try {
    await spec.prepare?.(job);
  } catch (e) {
    unregister();
    await job.fail(failText(message(e))).catch(() => {});
    throw e;
  }
  spec
    .work(job)
    // 工作結束卻沒有標成做完或失敗（還在跑）：標成失敗，這一步才能重新開始
    .then(() => job.fail('這一步沒有做完'))
    .catch((e: unknown) => {
      if (e instanceof JobStopped) return;
      const cancelled = ac.signal.aborted;
      if (!cancelled) runs.logJobError(e);
      return job.fail(failText(cancelled ? CANCELLED : message(e)));
    })
    .catch(runs.logJobError)
    .finally(unregister);
  return (await runs.getRun(runId)).run;
}

/** 這筆分析在背景跑的是哪一步（沒有就是 undefined） */
export const runningJob = (runId: string): StageName | undefined => state.stageJobs.get(runId)?.stage;

/** 取消 stage 這一步的背景工作；沒有就 404 */
export function cancelJob(runId: string, stage: StageName): void {
  const entry = state.stageJobs.get(runId);
  if (entry?.stage !== stage) throw new runs.RunError(`這筆沒有正在進行的「${runs.STAGE_LABEL[stage]}」`, 404);
  entry.abort.abort();
}

/**
 * 跟著請求跑的講者工作（找講者、講者模型建議）：登記之後才能取消、刪除分析時才會停。
 * 同一筆的舊工作不要了（中止）。用完一定要呼叫 end
 */
export function trackRequest(runId: string): { signal: AbortSignal; end: () => void } {
  state.requestJobs.get(runId)?.abort.abort();
  const ac = new AbortController();
  const entry = { abort: ac };
  state.requestJobs.set(runId, entry);
  return {
    signal: ac.signal,
    end: () => void (state.requestJobs.get(runId) === entry && state.requestJobs.delete(runId)),
  };
}

/**
 * 跟著請求跑、但要把 stage 標成進行中的工作（第一次找講者）：開始時標 running；work 成功就存結果並標 done；
 * 失敗（包括被取消）就標 failed 並記下原因，再把錯誤原樣丟出去
 */
export async function runInRequest<R, S extends StageName>(
  runId: string,
  stage: S,
  work: (signal: AbortSignal) => Promise<{ result: R; data: StageFiles[S]; extra?: Omit<runs.StageExtra, 'owner'> }>,
): Promise<R> {
  await runs.setStage(runId, stage, { status: 'running' });
  const { signal, end } = trackRequest(runId);
  const job = handle(runId, stage, signal);
  try {
    const { result, data, extra } = await work(signal);
    await job.finish(data, extra);
    return result;
  } catch (e) {
    await job.fail(signal.aborted ? CANCELLED : message(e)).catch(() => {});
    throw e;
  } finally {
    end();
  }
}

/** 取消跟著請求跑的講者工作；回傳有沒有工作被取消 */
export function cancelRequest(runId: string): boolean {
  const entry = state.requestJobs.get(runId);
  if (!entry) return false;
  entry.abort.abort();
  state.requestJobs.delete(runId);
  return true;
}

/** 停掉這筆分析所有進行中的工作（刪除分析時） */
export function cancelAll(runId: string): void {
  state.stageJobs.get(runId)?.abort.abort();
  state.stageJobs.delete(runId);
  cancelRequest(runId);
}
