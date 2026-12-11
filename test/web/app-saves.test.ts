// 兩個延後的存檔（講者 0.6 秒、使用者的修正 0.5 秒）：作廢之後，排隊中的舊內容不能再送出去
// d：重新找講者時，排隊中的講者存檔不能之後被 flushSave 送出（會蓋掉新的換人點）
// f：伺服器說分析作廢時，排隊中的修正不能 0.5 秒後還送出
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const calls: string[] = [];
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string, init?: { method?: string }) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const body = url.endsWith('/progress')
      ? { running: false }
      : url === '/api/runs'
        ? { runs: [] }
        : url === '/api/collections'
          ? { collections: [] }
          : {};
    return { ok: true, status: 200, json: async () => body };
  }),
);
const { AppState } = await import('#lib/web/app.svelte.ts');
type Label = import('#lib/definition/type/unit.ts').Label;

let app: InstanceType<typeof AppState>;
beforeEach(() => {
  vi.useFakeTimers();
  calls.length = 0;
  app = new AppState();
  app.runId = 'r1';
});
afterEach(() => {
  for (const j of Object.values(app.jobs)) j.stop();
  vi.useRealTimers();
});
const puts = (path: string) => calls.filter((c) => c === `PUT /api/runs/r1/${path}`).length;

test('d: a speaker save waiting when the speakers are found again is dropped, also by a later flush', async () => {
  app.assignment.scheduleSave();
  await app.assignment.runSplit();
  await app.assignment.flushSave();
  await vi.advanceTimersByTimeAsync(2000);
  expect(puts('speakers')).toBe(0);
});

test('f: corrections waiting when the server resets the analysis are not sent', async () => {
  app.catalog.runs = [{ id: 'r1', stages: { analysis: { status: 'done' } } }];
  app.results.labels.set('s1', {
    id: 's1',
    function: 'acclaim',
    functionConfidence: 1,
    functionProbs: {},
    topic: 'policy',
    topicConfidence: 1,
    target: 'none',
    targetConfidence: 1,
    defenseType: 'not_defense',
    defenseConfidence: 1,
  } as Label);
  app.results.setOverride('s1', 'attack');
  app.applyRun({ id: 'r1', stages: { analysis: { status: 'pending' } } });
  expect(app.results.labels.size).toBe(0);
  await vi.advanceTimersByTimeAsync(2000);
  await app.results.flushOverrides();
  expect(puts('overrides')).toBe(0);
});

test('a waiting correction is still sent after its delay when nothing resets it', async () => {
  app.results.labels.set('s1', { id: 's1', function: 'acclaim' } as Label);
  app.results.setOverride('s1', 'attack');
  await vi.advanceTimersByTimeAsync(600);
  expect(puts('overrides')).toBe(1);
});
