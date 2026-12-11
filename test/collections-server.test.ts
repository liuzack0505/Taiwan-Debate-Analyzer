// 分區的 API：清單、新增、改名、排順序、移動分析、刪除，錯誤的內容回 400 / 404
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';

const tmp = mkdtempSync(path.join(tmpdir(), 'debate-collections-server-'));
const dataDir = path.join(tmp, 'data');
let app: RunningApp;
before(async () => {
  app = await startApp({ DATA_DIR: dataDir, EXAMPLES_DIR: path.join(tmp, 'examples'), MOCK: '1' });
});
after(async () => {
  await app?.stop();
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = async (method: string, url: string, body?: unknown): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${app.url}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

test('the collection API changes data/collections.json and every answer is the whole list', async () => {
  assert.deepEqual((await api('GET', '/api/collections')).body, { collections: [] });
  const run = (await api('POST', '/api/runs', { source: { kind: 'paste' } })).body.run;
  let r = await api('POST', '/api/collections', { name: '2026地方選舉' });
  assert.equal(r.status, 200);
  const a = r.body.collections[0];
  r = await api('POST', '/api/collections', { name: '2026公投' });
  const b = r.body.collections[1];
  r = await api('PUT', '/api/collections/order', { ids: [b.id, a.id] });
  assert.deepEqual(
    r.body.collections.map((s: { name: string }) => s.name),
    ['2026公投', '2026地方選舉'],
  );
  r = await api('PATCH', `/api/collections/${a.id}`, { name: '2024總統大選' });
  assert.equal(r.body.collections[1].name, '2024總統大選');
  r = await api('PUT', `/api/runs/${run.id}/collection`, { collection: a.id });
  assert.deepEqual(r.body.collections[1].runs, [run.id]);
  assert.deepEqual(JSON.parse(readFileSync(path.join(dataDir, 'collections.json'), 'utf8')), r.body.collections);
  r = await api('DELETE', `/api/collections/${a.id}`);
  assert.deepEqual(
    r.body.collections.map((s: { id: string }) => s.id),
    [b.id],
  );
  assert.equal((await api('GET', `/api/runs/${run.id}`)).status, 200, 'the run stays');
});

test('bad requests are refused', async () => {
  const run = (await api('POST', '/api/runs', { source: { kind: 'paste' } })).body.run;
  assert.equal((await api('POST', '/api/collections', { name: '' })).status, 400);
  assert.equal((await api('POST', '/api/collections', { name: '未歸類' })).status, 400);
  assert.equal((await api('PATCH', '/api/collections/s00000000', { name: '甲' })).status, 404);
  assert.equal((await api('DELETE', '/api/collections/s00000000')).status, 404);
  assert.equal((await api('PUT', '/api/collections/order', { ids: 'x' })).status, 400);
  assert.equal((await api('PUT', `/api/runs/${run.id}/collection`, {})).status, 400);
  assert.equal((await api('PUT', `/api/runs/${run.id}/collection`, { collection: 's00000000' })).status, 404);
  assert.equal(
    (await api('PUT', '/api/runs/11111111-1111-4111-8111-111111111111/collection', { collection: null })).status,
    404,
  );
  const r = await api('PUT', `/api/runs/${run.id}/collection`, { collection: null });
  assert.equal(r.status, 200);
});
