// 分區（collection-store.ts）：新增、改名、刪除、排順序、移動分析、名字的規則、刪除分析時拿掉，以及公開網站的 examples/collections.json
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, test } from 'vitest';
import { groupByCollection } from '#lib/rule/collections.ts';

const base = mkdtempSync(path.join(tmpdir(), 'debate-collections-'));
process.env.DATA_DIR = path.join(base, 'data');
process.env.EXAMPLES_DIR = path.join(base, 'examples');
const runs = await import('#lib/server/runs.ts');
const c = await import('#lib/server/collection-store.ts');

const file = () => path.join(process.env.DATA_DIR!, 'collections.json');
const publicFile = path.join(process.env.EXAMPLES_DIR!, 'collections.json');
const onDisk = () => JSON.parse(readFileSync(file(), 'utf8'));
const names = (list: { name: string }[]) => list.map((s) => s.name);
const source = { kind: 'paste' as const };

beforeEach(() => {
  rmSync(file(), { force: true });
  rmSync(process.env.EXAMPLES_DIR!, { recursive: true, force: true });
});

test('runs are saved in data/runs/<id>/ and a new run is in no collection', async () => {
  const run = await runs.createRun({ source });
  assert.ok(existsSync(path.join(process.env.DATA_DIR!, 'runs', run.id, 'run.json')));
  assert.deepEqual(await c.readCollections(), []);
  assert.equal(existsSync(file()), false);
});

test('create, rename, order and delete keep the order the user gives', async () => {
  await c.createCollection('2024總統大選');
  await c.createCollection(' 2026公投 ');
  let list = await c.createCollection('2026地方選舉');
  assert.deepEqual(
    names(list),
    ['2024總統大選', '2026公投', '2026地方選舉'],
    'new collections go last; names are trimmed',
  );
  assert.deepEqual(onDisk(), list);
  const [a, b, d] = list.map((s) => s.id);
  list = await c.orderCollections([d, b, a]);
  assert.deepEqual(names(list), ['2026地方選舉', '2026公投', '2024總統大選']);
  list = await c.renameCollection(b, '2026全國性公投');
  assert.deepEqual(names(list), ['2026地方選舉', '2026全國性公投', '2024總統大選']);
  assert.equal(list[1].id, b, 'a rename keeps the id');
  list = await c.deleteCollection(a);
  assert.deepEqual(names(list), ['2026地方選舉', '2026全國性公投']);
});

test('names: not empty, at most 20 characters, unique, not 未歸類', async () => {
  const [s] = await c.createCollection('甲');
  await assert.rejects(c.createCollection('   '), { status: 400, message: /空/ });
  await assert.rejects(c.createCollection('字'.repeat(21)), { status: 400, message: /20/ });
  await c.createCollection('字'.repeat(20));
  await assert.rejects(c.createCollection(' 甲'), { status: 400, message: /已經有/ });
  await assert.rejects(c.createCollection('未歸類'), { status: 400, message: /保留/ });
  await assert.rejects(c.createCollection(undefined), { status: 400 });
  await c.renameCollection(s.id, '甲'); // 和自己同名可以
  await assert.rejects(c.renameCollection('s00000000', '乙'), { status: 404 });
  await assert.rejects(c.deleteCollection('s00000000'), { status: 404 });
});

test('the order must name every collection once', async () => {
  const [a] = await c.createCollection('甲');
  const [, b] = await c.createCollection('乙');
  for (const bad of [[a.id], [a.id, a.id], [a.id, b.id, 'x'], [a.id, 'x'], 'no'])
    await assert.rejects(c.orderCollections(bad), { status: 400 });
});

test('a run is in one collection at most; moving it takes it out of the other one; null moves it to 未歸類', async () => {
  const run = await runs.createRun({ source });
  const [a] = await c.createCollection('甲');
  const [, b] = await c.createCollection('乙');
  let list = await c.moveRun(run.id, a.id);
  assert.deepEqual(
    list.map((s) => s.runs),
    [[run.id], []],
  );
  list = await c.moveRun(run.id, b.id);
  assert.deepEqual(
    list.map((s) => s.runs),
    [[], [run.id]],
  );
  list = await c.moveRun(run.id, b.id); // 已經在那裡：不變
  assert.deepEqual(
    list.map((s) => s.runs),
    [[], [run.id]],
  );
  list = await c.moveRun(run.id, null);
  assert.deepEqual(
    list.map((s) => s.runs),
    [[], []],
  );
  await assert.rejects(c.moveRun(run.id, 's00000000'), { status: 404 });
  await assert.rejects(c.moveRun('11111111-1111-4111-8111-111111111111', a.id), { status: 404 });
  await assert.rejects(c.moveRun('../x', a.id), { status: 400 });
});

test('deleting a collection sends its runs to 未歸類; deleting a run takes it out of its collection', async () => {
  const r1 = await runs.createRun({ source });
  const r2 = await runs.createRun({ source });
  const [a] = await c.createCollection('甲');
  await c.moveRun(r1.id, a.id);
  await c.moveRun(r2.id, a.id);
  await runs.deleteRun(r2.id);
  assert.deepEqual((await c.readCollections())[0].runs, [r1.id]);
  await c.deleteCollection(a.id);
  assert.ok(
    (await runs.listRuns()).some((r) => r.id === r1.id),
    'the run itself stays',
  );
});

test('a corrupt file is an error, not an empty list', async () => {
  mkdirSync(process.env.DATA_DIR!, { recursive: true });
  writeFileSync(file(), '{ broken');
  await assert.rejects(c.readCollections(), { status: 500 });
  await assert.rejects(c.createCollection('甲'), { status: 500 });
});

test('the public file follows every change: same order and names, only published runs, no empty collection', async () => {
  const r1 = await runs.createRun({ source });
  const r2 = await runs.createRun({ source });
  const r3 = await runs.createRun({ source });
  await c.createCollection('甲');
  assert.equal(existsSync(publicFile), false, 'nothing is published: no public file');
  mkdirSync(process.env.EXAMPLES_DIR!, { recursive: true });
  const entry = (id: string) => ({
    id,
    title: id,
    videoId: null,
    candidates: [],
    duration: 1,
    publishedAt: '2026-11-25T00:00:00.000Z',
    hash: 'h',
  });
  writeFileSync(path.join(process.env.EXAMPLES_DIR!, 'index.json'), JSON.stringify([entry(r1.id), entry(r3.id)]));
  const [a] = await c.readCollections();
  const [, b] = await c.createCollection('乙');
  await c.moveRun(r1.id, b.id);
  await c.moveRun(r2.id, a.id); // 沒有發佈
  const pub = () => JSON.parse(readFileSync(publicFile, 'utf8'));
  assert.deepEqual(pub(), [{ id: b.id, name: '乙', runs: [r1.id] }]);
  await c.moveRun(r3.id, a.id);
  await c.orderCollections([b.id, a.id]);
  await c.renameCollection(a.id, '甲二');
  assert.deepEqual(pub(), [
    { id: b.id, name: '乙', runs: [r1.id] },
    { id: a.id, name: '甲二', runs: [r3.id] },
  ]);
  await c.deleteCollection(b.id);
  assert.deepEqual(pub(), [{ id: a.id, name: '甲二', runs: [r3.id] }]);
  const { unpublish } = await import('#lib/server/publish-store.ts');
  await unpublish(r3.id);
  assert.deepEqual(pub(), []);
});

test('groupByCollection: the order of the collections, the items in their own order, the rest last', () => {
  const cols = [
    { id: 'b', name: '乙', runs: ['3'] },
    { id: 'a', name: '甲', runs: ['1', '9'] },
  ];
  const items = [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }];
  assert.deepEqual(groupByCollection(cols, items, { id: 'r', name: '未歸類', keepRest: true }), [
    { id: 'b', name: '乙', items: [{ id: '3' }] },
    { id: 'a', name: '甲', items: [{ id: '1' }] },
    { id: 'r', name: '未歸類', items: [{ id: '2' }, { id: '4' }] },
  ]);
  assert.deepEqual(
    groupByCollection(cols, [{ id: '1' }], { id: 'o', name: '其他', keepRest: false }).map((g) => g.id),
    ['b', 'a'],
  );
  assert.deepEqual(
    groupByCollection([], [], { id: 'r', name: '未歸類', keepRest: true }).map((g) => g.id),
    ['r'],
  );
});
