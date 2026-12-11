// 一個步驟的工作在網頁這邊（step-job.svelte.ts）：輪詢進度、空檔、做完、失敗、換了分析、停止、開始、取消。
// 轉錄、切分單位、逐句分類、政見摘要都用同一個，所以這些只在這裡測一次（假的 api、假的計時器）
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { StepJob, type StepJobOptions } from '#lib/web/step-job.svelte.ts';

type Reply = unknown | (() => unknown);
let replies: Record<string, Reply[]>;
let calls: string[];
const api = vi.fn(async (method: string, url: string, body?: unknown) => {
  calls.push(`${method} ${url}${body ? ' ' + JSON.stringify(body) : ''}`);
  const key = `${method} ${url}`;
  const r = (replies[key] ?? []).shift();
  if (r === undefined) throw new Error(`沒有準備 ${key} 的回答`);
  const v = typeof r === 'function' ? (r as () => unknown)() : r;
  if (v instanceof Error) throw v;
  return v;
});
const run = (status: string, extra: Record<string, unknown> = {}) => ({
  run: { id: 'r1', stages: { units: { status, ...extra } } },
  units: { turns: [1] },
});
const running = (done: number, total: number) => ({
  running: true,
  stage: 'units',
  progress: { phase: 'split', done, total },
});
const idle = { running: false };

let current = 'r1';
let stages: string[];
let done: { status: string }[];
let loaded: number;
function make(more: Partial<StepJobOptions> = {}) {
  return new StepJob({
    stage: 'units',
    api,
    runId: () => current,
    isCurrent: (id) => id === current,
    setStage: (s) => void stages.push(s),
    onLoaded: () => void loaded++,
    onDone: (_g, st) => void done.push(st),
    ...more,
  });
}
const tick = async (ms = 1000) => {
  await vi.advanceTimersByTimeAsync(ms);
};

beforeEach(() => {
  vi.useFakeTimers();
  replies = {};
  calls = [];
  stages = [];
  done = [];
  loaded = 0;
  current = 'r1';
  api.mockClear();
});
afterEach(() => vi.useRealTimers());

test('while the step runs: running, progress text and the local stage; polls every second; done applies the run and stops', async () => {
  replies['GET /api/runs/r1/progress'] = [running(1, 4), running(3, 4), idle];
  replies['GET /api/runs/r1'] = [run('done')];
  const job = make();
  await job.watch('r1');
  expect([job.running, job.progressText, stages]).toEqual([true, '1 / 4', ['running']]);
  await tick();
  expect(job.progressText).toBe('3 / 4');
  await tick();
  expect([job.running, job.progress, job.error, done.length, loaded]).toEqual([false, null, '', 1, 1]);
  await tick(5000);
  expect(calls.filter((c) => c.endsWith('/progress')).length).toBe(3); // 做完就不再問
});

test('the gap: the run says running but memory has no progress yet, so it keeps polling', async () => {
  replies['GET /api/runs/r1/progress'] = [idle, idle];
  replies['GET /api/runs/r1'] = [run('running'), run('failed', { error: '已取消' })];
  const job = make({ failText: (e) => `中斷：${e}` });
  await job.watch('r1');
  expect([job.running, done.length]).toEqual([true, 0]);
  await tick();
  expect([job.running, job.error, done]).toEqual([false, '中斷：已取消', [{ status: 'failed', error: '已取消' }]]);
});

test('another run opened: no change, no more polling; stop() stops; a failed read is tried again', async () => {
  replies['GET /api/runs/r1/progress'] = [running(1, 4), new Error('down'), running(2, 4)];
  replies['GET /api/runs/r1'] = [new Error('down')];
  const job = make();
  await job.watch('r1');
  await tick(); // 進度讀不到、完整的也讀不到：等一下再試
  await tick();
  expect(job.progressText).toBe('2 / 4');
  current = 'r2';
  replies['GET /api/runs/r1/progress'] = [running(4, 4)];
  await tick();
  expect(job.progressText).toBe('2 / 4'); // 看的是別筆：不動畫面
  await tick(5000);
  const n = calls.length;
  current = 'r1';
  replies['GET /api/runs/r1/progress'] = [running(1, 4), running(2, 4)];
  await job.watch('r1');
  job.stop();
  await tick(5000);
  expect(calls.length).toBe(n + 1);
});

test('start: before → POST → after → running → watch; a refused start shows the error and does not poll', async () => {
  const order: string[] = [];
  replies['POST /api/runs/r1/units'] = [{ run: {} }, new Error('「逐句分類」進行中，請先取消')];
  replies['GET /api/runs/r1/progress'] = [running(0, 4)];
  const job = make({
    before: () => void order.push('before'),
    after: (b) => void order.push(`after ${JSON.stringify(b)}`),
    describe: (p) => `切分 ${p?.done}`,
  });
  await job.start({ mode: 'all' });
  expect(order).toEqual(['before', 'after {"mode":"all"}']);
  expect(calls.slice(0, 2)).toEqual(['POST /api/runs/r1/units {"mode":"all"}', 'GET /api/runs/r1/progress']);
  expect([job.running, job.progressText, stages[0]]).toEqual([true, '切分 0', 'running']);
  job.stop();
  job.reset();
  calls = [];
  await job.start({ mode: 'changed' });
  expect([job.running, job.error, calls.length]).toEqual([false, '「逐句分類」進行中，請先取消', 1]);
  await tick(3000);
  expect(calls.length).toBe(1);
});

test('cancel posts to the watched run; a failure shows its error', async () => {
  replies['GET /api/runs/r9/progress'] = [running(1, 2)];
  replies['POST /api/runs/r9/units/cancel'] = [{ cancelling: true }];
  current = 'r9';
  const job = make();
  await job.watch('r9');
  await job.cancel();
  expect(calls).toContain('POST /api/runs/r9/units/cancel');
  replies['POST /api/runs/r9/units/cancel'] = [new Error('這筆沒有正在進行的「切分單位」')];
  await job.cancel();
  expect(job.error).toBe('這筆沒有正在進行的「切分單位」');
  job.stop();
});
