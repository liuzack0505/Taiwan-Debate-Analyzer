// 步驟狀態跟著伺服器：網頁不猜後面哪些步驟作廢，用伺服器回的這一筆；伺服器說分析回到還沒做時，畫面上的結果才清掉
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const stages = (over: Record<string, string>) =>
  Object.fromEntries(
    Object.entries({
      transcript: 'done',
      speakers: 'done',
      units: 'done',
      analysis: 'done',
      summary: 'pending',
      ...over,
    }).map(([k, v]) => [k, { status: v }]),
  );
// 伺服器：開始切分單位時這一步進行中、分析還在；取消之後切分單位失敗，分析還是做完的
const replies: Record<string, unknown> = {
  'POST /api/runs/r1/units': { run: { id: 'r1', stages: stages({ units: 'running' }) } },
  'GET /api/runs/r1/progress': { running: false },
  'GET /api/runs/r1': { run: { id: 'r1', stages: stages({ units: 'failed' }) }, units: null },
  'GET /api/runs': { runs: [{ id: 'r1', stages: stages({ units: 'failed' }) }] },
  'GET /api/collections': { collections: [] },
};
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string, init?: { method?: string }) => ({
    ok: true,
    status: 200,
    json: async () => replies[`${init?.method ?? 'GET'} ${url}`] ?? {},
  })),
);
const { AppState } = await import('#lib/web/app.svelte.ts');
type Label = import('#lib/definition/type/unit.ts').Label;

let app: InstanceType<typeof AppState>;
afterEach(() => {
  for (const j of Object.values(app.jobs)) j.stop();
});
const analysisStatus = () => app.catalog.find('r1')?.stages.analysis.status;

test('redoing the units and cancelling keeps the analysis: the server did not reset it, so the page does not either', async () => {
  app = new AppState();
  app.runId = 'r1';
  app.catalog.runs = [{ id: 'r1', stages: stages({}) }];
  app.results.labels.set('s1', { id: 's1', function: 'acclaim' } as Label);
  await app.jobs.units.start({ mode: 'all' });
  await vi.waitFor(() => expect(app.jobs.units.running).toBe(false));
  expect(app.catalog.find('r1')?.stages.units.status).toBe('failed');
  expect(analysisStatus()).toBe('done');
  expect(app.results.labels.size).toBe(1);
});

test('the start reply sets the step states: the step runs, and a step the server reset is cleared on the page', async () => {
  app = new AppState();
  app.runId = 'r1';
  app.catalog.runs = [{ id: 'r1', stages: stages({}) }];
  app.results.labels.set('s1', { id: 's1', function: 'acclaim' } as Label);
  app.applyRun({ id: 'r1', stages: stages({ units: 'done', analysis: 'running', summary: 'pending' }) });
  expect([analysisStatus(), app.results.labels.size]).toEqual(['running', 1]);
  app.applyRun({ id: 'r1', stages: stages({ analysis: 'pending' }) });
  expect([analysisStatus(), app.results.labels.size]).toEqual(['pending', 0]);
});
