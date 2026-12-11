// 切分單位這一步（背景工作）：只切還沒有單位的輪次、每切好一輪就存、進度、取消後接著做、已經都切好就不送請求、擋下不能開始的情況
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'vitest';
import type { Mark } from '#lib/definition/type/speaker.ts';
import { full } from '../helpers/saved-run.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-units-')), 'data');
const runs = await import('#lib/server/runs.ts');
const { assignment } = await import('#lib/server/speakers/assignment-save.ts');
const { startUnits } = await import('#lib/server/units-job.ts');
const { cancelJob, runningJob } = await import('#lib/server/stage-jobs.ts');
const cancelUnits = (id: string) => cancelJob(id, 'units');
const isSplittingUnits = (id: string) => runningJob(id) === 'units';
const { fakeModel, textOf } = await import('../helpers/model.ts');
let restoreModel = () => {};

const cands = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
// 每一輪兩句、每句兩段：主持人 0–3、甲 4–7、乙 8–11、甲 12–15
const cues = Array.from({ length: 16 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: i % 2 ? `這是第${i}段比較長的發言內容。` : `這是第${i}段比較長的發言，`,
}));
const marks = [
  { cue: 4, speaker: 'c1' },
  { cue: 8, speaker: 'c2' },
  { cue: 12, speaker: 'c1' },
];

let calls = 0;
let wait = 0;
let slowAfterFirst = false; // 第一個請求馬上回，其他的要等（取消用）
const keep = { env: { ...process.env } };
beforeEach(() => {
  calls = 0;
  wait = 0;
  slowAfterFirst = false;
  process.env.OPENROUTER_API_KEY = 'test';
  delete process.env.MOCK;
  // 假的模型：整輪一個單位；wait 毫秒後才回（可以被取消）；每個請求花費 US$0.001
  restoreModel = fakeModel(async (messages, { signal }) => {
    calls++;
    const ms = slowAfterFirst ? (calls === 1 ? 0 : 500) : wait;
    if (ms)
      await new Promise((r, j) => {
        const t = setTimeout(r, ms);
        signal?.addEventListener('abort', () => (clearTimeout(t), j(new Error('aborted'))));
      });
    const ids = [...textOf(messages.at(-1)!).matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));
    return { content: JSON.stringify({ units: [[ids[0], ids.at(-1)]] }), usage: { cost: 0.001 } };
  }).restore;
});
afterEach(() => {
  restoreModel();
  for (const k of ['OPENROUTER_API_KEY', 'TYPESAFE_API_KEY', 'MOCK'])
    if (keep.env[k] === undefined) delete process.env[k];
    else process.env[k] = keep.env[k];
});

async function newRun(m: Mark[] = marks) {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.completeStage(id, 'transcript', { cues });
  await runs.completeStage(id, 'speakers', assignment({ candidates: cands, marks: m, cues }), { candidates: cands });
  return id;
}
async function settle(id: string) {
  for (let i = 0; i < 400 && isSplittingUnits(id); i++) await new Promise((r) => setTimeout(r, 10));
  return full(await runs.getRun(id));
}

test('the unit step splits every turn, saves the units and is done; a second start sends nothing', async () => {
  const id = await newRun();
  await startUnits(id);
  const g = await settle(id);
  assert.equal(g.run.stages.units.status, 'done');
  assert.equal(calls, 4);
  assert.deepEqual(
    g.units.turns.map((u: { speaker: string; from: number; to: number; starts: number[] }) => [
      u.speaker,
      u.from,
      u.to,
      u.starts,
    ]),
    [
      ['mod', 0, 3, [0]],
      ['c1', 4, 7, [4]],
      ['c2', 8, 11, [8]],
      ['c1', 12, 15, [12]],
    ],
  );
  assert.equal(g.units.model, 'anthropic/claude-haiku-5.5');
  assert.ok(Math.abs(g.units.modelCost! - 0.004) < 1e-9, 'the cost of the 4 requests is saved');
  await startUnits(id);
  assert.equal(calls, 4, 'no request when every turn has units');
  assert.equal((await settle(id)).run.stages.units.status, 'done');
});

test('mode all discards the saved units and cuts every turn again; mode changed sends nothing when every turn has units', async () => {
  const id = await newRun();
  await startUnits(id);
  await settle(id);
  calls = 0;
  await startUnits(id, { mode: 'changed' });
  assert.equal((await settle(id)).run.stages.units.status, 'done');
  assert.equal(calls, 0);
  await startUnits(id, { mode: 'all' });
  const g = await settle(id);
  assert.equal(g.run.stages.units.status, 'done');
  assert.equal(calls, 4, 'every turn is sent again');
  assert.equal(g.units.turns.length, 4);
  assert.ok(Math.abs(g.units.modelCost! - 0.004) < 1e-9, 'mode all counts from 0');
  await assert.rejects(startUnits(id, { mode: 'x' as never }), /mode/);
});

test('a cancel keeps the finished turns, and the next start splits only the others', async () => {
  const id = await newRun();
  slowAfterFirst = true;
  await startUnits(id);
  // 等第一輪存好再取消
  for (let i = 0; i < 200 && !(full(await runs.getRun(id)).units?.turns?.length >= 1); i++)
    await new Promise((r) => setTimeout(r, 10));
  cancelUnits(id);
  let g = await settle(id);
  assert.equal(g.run.stages.units.status, 'failed');
  assert.equal(g.run.stages.units.error, '已取消');
  const done = g.units.turns.length;
  assert.ok(done >= 1 && done < 4, `${done} turns kept`);
  calls = 0;
  slowAfterFirst = false;
  await startUnits(id);
  g = await settle(id);
  assert.equal(g.run.stages.units.status, 'done');
  assert.equal(calls, 4 - done);
  assert.equal(g.units.turns.length, 4);
  assert.ok(Math.abs(g.units.modelCost! - 0.004) < 1e-9, 'the next start adds to the cost of the kept turns');
});

test('the unit step reports its progress while it runs', async () => {
  const id = await newRun();
  wait = 40;
  await startUnits(id);
  const seen = new Set<string>();
  for (let i = 0; i < 200 && isSplittingUnits(id); i++) {
    const p = full(await runs.getRun(id)).run.stages.units.progress as
      | { phase: string; done: number; total: number }
      | undefined;
    if (p) seen.add(`${p.phase}:${p.total}`);
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(seen.has('split:4'), [...seen].join());
});

test('without keys or in mock mode every turn uses one unit per sentence and the step is done', async () => {
  delete process.env.OPENROUTER_API_KEY;
  const id = await newRun();
  await startUnits(id);
  const g = await settle(id);
  assert.equal(g.run.stages.units.status, 'done');
  assert.equal(calls, 0);
  assert.deepEqual(g.units.turns[1].starts, [4, 6]); // 兩句
  assert.ok(g.units.turns.every((u: { fallback: boolean }) => u.fallback));
});

test('the unit step refuses to start while a turn point needs a speaker', async () => {
  const id = await newRun([...marks, { cue: 14, speaker: 'other', suggested: true, unknown: true }]);
  await assert.rejects(
    startUnits(id),
    (e: Error & { status?: number }) => e.status === 409 && /1 個換人點不知道是誰/.test(e.message),
  );
  assert.equal(calls, 0);
});
