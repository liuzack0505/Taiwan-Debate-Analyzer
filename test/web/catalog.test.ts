// 分析紀錄和分區：讀清單、刪除（也從分區拿掉）、步驟狀態先畫在畫面上、分區的寫入用伺服器回的清單、讀不到清單時留著舊的
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { Catalog } = await import('#lib/web/catalog.svelte.ts');

let calls: string[];
let replies: Record<string, unknown>;
let catalog: InstanceType<typeof Catalog>;
beforeEach(() => {
  calls = [];
  replies = {};
  catalog = new Catalog({
    api: async (method, url, body) => {
      calls.push(`${method} ${url}${body ? ` ${JSON.stringify(body)}` : ''}`);
      const r = replies[`${method} ${url}`];
      if (r instanceof Error) throw r;
      return r ?? {};
    },
  });
});

test('loadRuns reads the runs and the collections; a failed read keeps what was there', async () => {
  replies['GET /api/runs'] = { runs: [{ id: 'a' }, { id: 'b' }] };
  replies['GET /api/collections'] = { collections: [{ id: 's1', name: '一', runs: ['a'] }] };
  await catalog.loadRuns();
  expect(catalog.runs.map((r) => r.id)).toEqual(['a', 'b']);
  replies['GET /api/runs'] = new Error('離線');
  await catalog.loadRuns();
  expect(catalog.runs.length).toBe(2);
});

test('deleteRun removes the run from the list and from its collection; a failed delete throws and keeps it', async () => {
  catalog.runs = [{ id: 'a' }, { id: 'b' }];
  catalog.collections = [{ id: 's1', name: '一', runs: ['a', 'b'] }];
  await catalog.deleteRun('a');
  expect(catalog.runs.map((r) => r.id)).toEqual(['b']);
  expect(catalog.collections[0].runs).toEqual(['b']);
  replies['DELETE /api/runs/b'] = new Error('不行');
  await expect(catalog.deleteRun('b')).rejects.toThrow('不行');
  expect(catalog.runs.length).toBe(1);
});

test('localStage marks a step of one run at once, with the error only for a failure; patch takes the server stages', () => {
  catalog.runs = [{ id: 'a', stages: { units: { status: 'done' } } }];
  catalog.localStage('a', 'units', 'failed', '壞了');
  expect(catalog.find('a')!.stages.units).toEqual({ status: 'failed', error: '壞了' });
  catalog.localStage('a', 'units', 'running', '不留');
  expect(catalog.find('a')!.stages.units.error).toBeUndefined();
  catalog.localStage(null, 'units', 'done');
  catalog.patch('a', { units: { status: 'done' } });
  expect(catalog.find('a')!.stages).toEqual({ units: { status: 'done' } });
  expect(catalog.find(null)).toBeUndefined();
});

test('the collection writes take the list the server returns; a new one is the last', async () => {
  replies['POST /api/collections'] = {
    collections: [
      { id: 's1', name: '一', runs: [] },
      { id: 's2', name: '二', runs: [] },
    ],
  };
  expect((await catalog.createCollection('二')).id).toBe('s2');
  replies['PUT /api/runs/a/collection'] = { collections: [{ id: 's1', name: '一', runs: ['a'] }] };
  await catalog.moveRun('a', 's1');
  expect(catalog.collections).toEqual([{ id: 's1', name: '一', runs: ['a'] }]);
  expect(calls.at(-1)).toBe('PUT /api/runs/a/collection {"collection":"s1"}');
});

test('the home page opens the collection of the address, else the last one picked, else unsorted', () => {
  localStorage.removeItem('debate-analyzer.collection');
  catalog.openCollection(null);
  expect(catalog.collection).toBe('unsorted');
  catalog.pickCollection('s2');
  catalog.openCollection(null);
  expect(catalog.collection).toBe('s2');
  catalog.openCollection('s1');
  expect(catalog.collection).toBe('s1');
});
