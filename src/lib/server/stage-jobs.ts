// 工作只能透過 job 寫這筆分析：每一次寫入都只在這一步還在跑的時候才寫，所以被重設的步驟不會再把結果寫回去。
import type { StageFiles } from '#lib/rule/saved-run.ts';
import type { Progress, Run, StageName } from '#lib/definition/type/run.ts';
import * as runs from './runs.ts';
import { state } from './state.ts';

const CANCELLED = '已取消';

export class JobStopped extends Error {
  constructor() {
    super('這一步已經被重設');
  }
}

export interface Job<S extends StageName = StageName> {
  readonly signal: AbortSignal;
  save(fn: (cur: StageFiles[S] | null) => StageFiles[S] | undefined): Promise<boolean>;
  progress(p: Progress | null | undefined): Promise<void>;
  finish(data?: runs.StageData<S>, extra?: Omit<runs.StageExtra, 'owner'>): Promise<boolean>;
  fail(message: string): Promise<boolean>;
  discard(): Promise<void>;
  reset(later: StageName): Promise<void>;
}

export interface JobSpec<S extends StageName> {
  prepare?: (job: Job<S>) => Promise<void>;
  work: (job: Job<S>) => Promise<void>;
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

export async function startJob<S extends StageName>(runId: string, stage: S, spec: JobSpec<S>): Promise<Run> {
  await runs.setStage(runId, stage, { status: 'running' });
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

export const runningJob = (runId: string): StageName | undefined => state.stageJobs.get(runId)?.stage;

export function cancelJob(runId: string, stage: StageName): void {
  const entry = state.stageJobs.get(runId);
  if (entry?.stage !== stage) throw new runs.RunError(`這筆沒有正在進行的「${runs.STAGE_LABEL[stage]}」`, 404);
  entry.abort.abort();
}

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

export function cancelRequest(runId: string): boolean {
  const entry = state.requestJobs.get(runId);
  if (!entry) return false;
  entry.abort.abort();
  state.requestJobs.delete(runId);
  return true;
}

export function cancelAll(runId: string): void {
  state.stageJobs.get(runId)?.abort.abort();
  state.stageJobs.delete(runId);
  cancelRequest(runId);
}
