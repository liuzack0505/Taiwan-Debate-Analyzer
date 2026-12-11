import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { loose } from '../helpers/saved-run.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'debate-runs-write-'));
process.env.DATA_DIR = path.join(dir, 'data');
const store = await import('#lib/server/runs.ts');
const { RENAME_RETRIES, createRun, writeJson } = store;
const { updateStageFile } = loose(store); // 這裡只測檔案怎麼寫：內容是隨便的

const err = (code: string) => Object.assign(new Error(`${code}: locked`), { code });
const tmpLeft = (d: string) => readdirSync(d).filter((f) => f.endsWith('.tmp'));

test('writeJson retries a transient EPERM/EBUSY/EACCES rename and then succeeds without leaving a temp file', async () => {
  const d = mkdtempSync(path.join(dir, 'a-'));
  const file = path.join(d, 'x.json');
  let calls = 0;
  const waits = [];
  const { rename } = await import('node:fs/promises');
  await writeJson(
    file,
    { ok: 1 },
    {
      wait: async (ms) => waits.push(ms),
      rename: async (a, b) =>
        ++calls <= 3 ? Promise.reject(err(['EPERM', 'EBUSY', 'EACCES'][calls - 1])) : rename(a, b),
    },
  );
  assert.equal(calls, 4);
  assert.equal(waits.length, 3);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { ok: 1 });
  assert.deepEqual(tmpLeft(d), []);
});

test('writeJson gives up after the retries with the original error, keeps the old file and removes the temp file', async () => {
  const d = mkdtempSync(path.join(dir, 'b-'));
  const file = path.join(d, 'x.json');
  writeFileSync(file, '{"old":true}');
  const e = err('EPERM');
  let waits = 0;
  await assert.rejects(
    writeJson(file, { new: 1 }, { wait: async () => waits++, rename: async () => Promise.reject(e) }),
    (got) => got === e,
  );
  assert.equal(waits, RENAME_RETRIES);
  assert.equal(readFileSync(file, 'utf8'), '{"old":true}');
  assert.deepEqual(tmpLeft(d), []);
});

test('writeJson does not retry other errors', async () => {
  const d = mkdtempSync(path.join(dir, 'c-'));
  let waits = 0;
  await assert.rejects(
    writeJson(
      path.join(d, 'x.json'),
      {},
      { wait: async () => waits++, rename: async () => Promise.reject(err('ENOENT')) },
    ),
    /ENOENT/,
  );
  assert.equal(waits, 0);
  assert.deepEqual(tmpLeft(d), []);
});

// 瀏覽器輪詢那種讀取頻率（多個分頁，每隔幾毫秒讀一次）：存檔都要成功，讀到的一定是完整的 JSON。
// 用一刻不停的讀取迴圈（scripts/repro-run-write-contention.mjs 預設）比真實情況嚴苛很多，不在這裡測
const payload = (n: number) => ({
  n,
  labels: Array.from({ length: 2000 }, (_, i) => ({ id: `s${i}`, text: '政見發表會逐句分析'.repeat(4) })),
});

test('saves succeed while the same file is read repeatedly, in this process and in another one', {
  timeout: 120000,
}, async () => {
  const run = await createRun({ source: { kind: 'sample' } });
  const file = path.join(process.env.DATA_DIR!, 'runs', run.id, 'analysis.json');
  await updateStageFile(run.id, 'analysis', () => payload(-1));
  const reader = fork(new URL('../../scripts/file-reader.mjs', import.meta.url), [file, '8'], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  let stop = false;
  let bad = 0;
  let reads = 0;
  const own = Array.from({ length: 2 }, async () => {
    while (!stop) {
      try {
        JSON.parse(await readFile(file, 'utf8'));
        reads++;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') bad++;
      }
      await new Promise((r) => setTimeout(r, 8));
    }
  });
  for (let i = 0; i < 40; i++) await updateStageFile(run.id, 'analysis', () => payload(i)); // 有任何一次丟錯，測試就失敗
  stop = true;
  await Promise.all(own);
  const childStats = await new Promise<{ bad: number; reads: number }>((resolve) => {
    reader.once('message', resolve);
    reader.send('stop');
  });
  reader.kill();
  assert.equal(bad + childStats.bad, 0, 'readers only ever saw complete JSON');
  assert.ok(reads + childStats.reads > 0);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).n, 39);
});
