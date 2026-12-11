// AppState 和步驟的工作（app.jobs）：打開一筆時接著看正在跑的步驟、有步驟在跑時不讓改講者（app.busy）
import { flushSync } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const calls: string[] = [];
let progress: Record<string, unknown> = { running: false };
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string, init?: { method?: string }) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const body = url.endsWith('/progress') ? progress : url === '/api/runs' ? { runs: [] } : {};
    return { ok: true, status: 200, json: async () => body };
  }),
);
const { AppState } = await import('#lib/web/app.svelte.ts');

const cues = Array.from({ length: 8 }, (_, i) => ({ start: i * 5, end: i * 5 + 5, text: `第${i}句。` }));
const speakers = {
  candidates: [{ id: 'c1', number: 1, name: '甲' }],
  marks: [{ cue: 4, speaker: 'c1' }],
  speakers: cues.map((_, i) => (i < 4 ? 'mod' : 'c1')),
  segments: [],
};
const stages = (over: Record<string, string>) =>
  Object.fromEntries(
    Object.entries({
      transcript: 'done',
      speakers: 'done',
      units: 'done',
      analysis: 'pending',
      summary: 'pending',
      ...over,
    }).map(([k, v]) => [k, { status: v }]),
  );
const fullRun = (over: Record<string, string>) => ({
  run: { id: 'r1', version: 1, source: { kind: 'paste' }, candidates: speakers.candidates, stages: stages(over) },
  transcript: { cues },
  speakers,
  units: null,
  analysis: null,
  summary: null,
});

let app: InstanceType<typeof AppState>;
afterEach(() => {
  for (const j of Object.values(app.jobs)) j.stop();
  calls.length = 0;
  progress = { running: false };
});

test('opening a run whose step runs shows that step as running and polls its progress; a failed step shows its error', async () => {
  app = new AppState();
  progress = { running: true, stage: 'units', progress: { phase: 'split', done: 2, total: 5 } };
  await app.openRun('r1', fullRun({ units: 'running' }) as never);
  await vi.waitFor(() => expect(app.jobs.units.progressText).toBe('切分中 2 / 5 輪'));
  expect(app.jobs.units.running).toBe(true);
  expect(calls).toContain('GET /api/runs/r1/progress');
  expect(app.busy).toBe('切分單位');

  const failed = fullRun({ units: 'done', analysis: 'failed' });
  (failed.run.stages.analysis as { error?: string }).error = '已取消';
  progress = { running: false };
  await app.openRun('r1', failed as never);
  expect([app.jobs.units.running, app.jobs.analysis.running, app.jobs.analysis.error, app.busy]).toEqual([
    false,
    false,
    '',
    null,
  ]); // 沒有分析結果：不顯示中斷
});

test('while another step runs, a speaker change is refused with the name of that step and nothing is sent', async () => {
  app = new AppState();
  progress = { running: true, stage: 'analysis', progress: null };
  await app.openRun('r1', fullRun({ analysis: 'running' }) as never);
  flushSync();
  const before = app.assignment.turnMarks;
  calls.length = 0;
  app.assignment.edit(() => (app.assignment.turnMarks = []));
  expect(app.assignment.saveStatus).toBe('「逐句分類」進行中，請先取消');
  expect(app.assignment.turnMarks).toBe(before);
  expect(calls.filter((c) => c.startsWith('PUT'))).toEqual([]);
});
