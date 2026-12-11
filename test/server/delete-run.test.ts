// 刪除一次分析（runs.deleteRun）：資料夾、讀不了的分析、發佈的分析、進行中的工作、不合法和不存在的編號
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, test, vi } from 'vitest';
import { loose } from '../helpers/saved-run.ts';

const base = mkdtempSync(path.join(tmpdir(), 'debate-delete-'));
process.env.DATA_DIR = path.join(base, 'data');
process.env.EXAMPLES_DIR = path.join(base, 'examples');
const runs = await import('#lib/server/runs.ts');
const { state } = await import('#lib/server/state.ts');

const source = { kind: 'youtube' as const, url: 'https://youtu.be/dQw4w9WgXcQ', videoId: 'dQw4w9WgXcQ', title: 'T' };
const folder = (id: string) => path.join(runs.runsDir(), id);
afterEach(() => vi.restoreAllMocks());

test('deleting a run removes its folder and takes it off the run list', async () => {
  const { id } = await runs.createRun({ source });
  const other = await runs.createRun({ source });
  await runs.setStage(id, 'transcript', { status: 'done' });
  await runs.deleteRun(id);
  assert.equal(existsSync(folder(id)), false);
  const ids = (await runs.listRuns()).map((r) => r.id);
  assert.ok(!ids.includes(id));
  assert.ok(ids.includes(other.id));
  await assert.rejects(runs.getRun(id), { status: 404 });
});

test('an unreadable run can be deleted', async () => {
  const id = randomUUID();
  mkdirSync(folder(id), { recursive: true });
  writeFileSync(path.join(folder(id), 'run.json'), '{ broken');
  assert.ok((await runs.listRuns()).find((r) => r.id === id)?.unreadable);
  await runs.deleteRun(id);
  assert.equal(existsSync(folder(id)), false);
});

test('a published run is unpublished: its bundle and its index entry are gone; the list marks published runs', async () => {
  const { id } = await runs.createRun({ source });
  const kept = await runs.createRun({ source });
  const ex = process.env.EXAMPLES_DIR!;
  mkdirSync(ex, { recursive: true });
  writeFileSync(path.join(ex, `${id}.json`), '{}');
  writeFileSync(
    path.join(ex, 'index.json'),
    JSON.stringify([
      { id, title: 'T' },
      { id: kept.id, title: 'K' },
    ]),
  );
  const list = await runs.listRuns();
  assert.equal(list.find((r) => r.id === id)?.published, true);
  assert.equal(list.find((r) => r.id === kept.id)?.published, true);
  assert.ok(list.filter((r) => r.id !== id && r.id !== kept.id).every((r) => r.published === false));
  await runs.deleteRun(id);
  assert.equal(existsSync(path.join(ex, `${id}.json`)), false);
  assert.deepEqual(
    JSON.parse(readFileSync(path.join(ex, 'index.json'), 'utf8')).map((e: { id: string }) => e.id),
    [kept.id],
  );
});

test('a running job is stopped; its late writes are refused quietly and do not bring the folder back', async () => {
  const { id } = await runs.createRun({ source });
  await runs.setStage(id, 'transcript', { status: 'done' });
  await runs.setStage(id, 'speakers', { status: 'done' });
  await runs.setStage(id, 'units', { status: 'done' });
  await runs.setStage(id, 'analysis', { status: 'running' });
  const ac = new AbortController();
  state.stageJobs.set(id, { stage: 'analysis', abort: ac });
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  // 像分析工作的結尾：被停下就寫「已取消」，寫不了的錯誤交給 logJobError
  const job = new Promise<void>((resolve) => ac.signal.addEventListener('abort', () => resolve()))
    .then(() => runs.setStage(id, 'analysis', { status: 'failed', error: '已取消' }))
    .then(() => loose(runs).updateStageFile(id, 'analysis', () => ({ labels: [] })))
    .catch(runs.logJobError);
  await runs.deleteRun(id);
  await job;
  assert.ok(ac.signal.aborted);
  assert.equal(state.stageJobs.has(id), false);
  assert.equal(runs.liveProgress(id).running, false);
  assert.equal(existsSync(folder(id)), false);
  await assert.rejects(runs.setStage(id, 'analysis', { status: 'done' }), runs.RunDeleted);
  assert.equal(existsSync(folder(id)), false);
  assert.equal(errors.mock.calls.length, 0);
  runs.logJobError(new Error('其他的錯誤')); // 其他錯誤照樣印出來
  assert.equal(errors.mock.calls.length, 1);
});

test('a bad id is refused with 400 and an unknown id with 404; nothing is removed', async () => {
  const { id } = await runs.createRun({ source });
  await assert.rejects(runs.deleteRun('../data'), { status: 400 });
  await assert.rejects(runs.deleteRun(randomUUID()), { status: 404 });
  assert.ok(existsSync(folder(id)));
});
