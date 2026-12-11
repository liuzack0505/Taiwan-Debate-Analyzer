// 一筆分析同時只有一個步驟在跑：跑的時候，存講者、接續分析、只重做交鋒都被擋下（409，說出在跑的是哪一步），
// 在跑的步驟照常做完，結果不被刪掉或蓋掉
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, test } from 'vitest';
import type { Mark } from '#lib/definition/type/speaker.ts';
import { splitUnits } from '../helpers/units.ts';
import { analysisFile, full, loose } from '../helpers/saved-run.ts';

// 假的 Jev：馬上回第一個選項；分析靠 ANALYSIS_BATCH_DELAY_MS 慢下來
const jev = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const { questions } = JSON.parse(body);
    const answers: Record<string, unknown> = {};
    for (const [k, q] of Object.entries(
      questions as Record<string, { type: string; criteria: Record<string, string> }>,
    ))
      answers[k] =
        q.type === 'noul' ? { noul: 0.1 } : { choice: Object.keys(q.criteria)[0], confidence: 0.9, probabilities: {} };
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ usage: { input_tokens: 20 }, answers }));
  });
});
await new Promise<void>((r) => jev.listen(0, r));
afterAll(() => jev.close());
process.env.JEV_ENDPOINT = `http://127.0.0.1:${(jev.address() as AddressInfo).port}/v1/systemone`;
process.env.TYPESAFE_API_KEY = 'test';
delete process.env.MOCK;
delete process.env.OPENROUTER_API_KEY;
process.env.ANALYSIS_BATCH = '1';
process.env.ANALYSIS_BATCH_DELAY_MS = '40';
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-one-stage-')), 'data');

const runs = await import('#lib/server/runs.ts');
const { assignment, save } = await import('#lib/server/speakers/assignment-save.ts');
const { startAnalysis } = await import('#lib/server/analysis/analysis-job.ts');
const { startUnits } = await import('#lib/server/units-job.ts');
const { cancelJob, runningJob } = await import('#lib/server/stage-jobs.ts');
const cancelAnalysis = (id: string) => cancelJob(id, 'analysis');
const isAnalyzing = (id: string) => runningJob(id) === 'analysis';
const cancelUnits = (id: string) => cancelJob(id, 'units');
const isSplittingUnits = (id: string) => runningJob(id) === 'units';
const { fakeModel } = await import('../helpers/model.ts');
let restoreModel = () => {};

const cands = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const cues = Array.from({ length: 16 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: i % 2 ? `這是第${i}段比較長的發言內容。` : `這是第${i}段比較長的發言，`,
}));
const marks: Mark[] = [
  { cue: 4, speaker: 'c1' },
  { cue: 8, speaker: 'c2' },
  { cue: 12, speaker: 'c1' },
];

afterEach(() => {
  restoreModel();
  delete process.env.OPENROUTER_API_KEY;
});

async function newRun() {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.completeStage(id, 'transcript', { cues });
  await runs.completeStage(id, 'speakers', assignment({ candidates: cands, marks, cues }), { candidates: cands });
  await splitUnits(id);
  return id;
}
async function until(pred: () => boolean | Promise<boolean>, what: string) {
  for (let i = 0; i < 400; i++) {
    if (await pred()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`等不到：${what}`);
}
const refused = (stepName: RegExp) => (e: Error & { status?: number }) => e.status === 409 && stepName.test(e.message);

// 切分單位慢下來（每一輪等到被取消）：要有 OpenRouter 金鑰才會送切分的請求
function slowSplit() {
  process.env.OPENROUTER_API_KEY = 'test';
  restoreModel = fakeModel(
    (_m, { signal }) => new Promise((_r, j) => signal?.addEventListener('abort', () => j(new Error('aborted')))),
  ).restore;
}

test('a speaker save is refused while the analysis runs, and the analysis finishes with its labels', async () => {
  const id = await newRun();
  await startAnalysis(id);
  const got = full(await runs.getRun(id));
  assert.equal(got.run.stages.analysis.status, 'running');
  const changed = assignment({
    candidates: cands,
    marks: [
      { cue: 4, speaker: 'c2' },
      { cue: 8, speaker: 'c1' },
      { cue: 12, speaker: 'c2' },
    ],
    cues,
    saved: got.speakers,
  });
  await assert.rejects(save(id, got, changed, cands), refused(/逐句分類/));
  await until(() => !isAnalyzing(id), 'the analysis ends');
  const g = full(await runs.getRun(id));
  assert.equal(g.run.stages.analysis.status, 'done');
  assert.ok(g.analysis.labels.length > 0);
  assert.deepEqual(g.speakers.marks, marks, 'the speakers are not changed');
});

test('an analysis cannot continue while the units are split', async () => {
  const id = await newRun();
  await startAnalysis(id);
  await until(async () => (full(await runs.getRun(id)).analysis?.labels?.length ?? 0) >= 1, 'one label saved');
  cancelAnalysis(id);
  await until(() => !isAnalyzing(id), 'the analysis is cancelled');
  assert.equal(full(await runs.getRun(id)).analysis.complete, false);
  slowSplit();
  await startUnits(id, { mode: 'all' });
  await assert.rejects(startAnalysis(id, { mode: 'continue' }), refused(/切分單位/));
  assert.equal(full(await runs.getRun(id)).run.stages.units.status, 'running', 'the unit step continues');
  cancelUnits(id);
  await until(() => !isSplittingUnits(id), 'the unit step is cancelled');
});

test('the reply passes cannot be done again while the units are split', async () => {
  const id = await newRun();
  await startAnalysis(id);
  await until(() => !isAnalyzing(id), 'the analysis ends');
  assert.equal(full(await runs.getRun(id)).run.stages.analysis.status, 'done');
  slowSplit();
  await startUnits(id, { mode: 'all' });
  await assert.rejects(startAnalysis(id, { mode: 'exchanges' }), refused(/切分單位/));
  assert.equal(full(await runs.getRun(id)).run.stages.units.status, 'running', 'the unit step continues');
  cancelUnits(id);
  await until(() => !isSplittingUnits(id), 'the unit step is cancelled');
});

// ---- 規則本身（run store） ----

test('while one step runs, no other step of the run can start, finish or be discarded; the error names the running step', async () => {
  for (const busy of runs.STAGES) {
    const { id } = await runs.createRun({ source: { kind: 'paste' } });
    await runs.setStage(id, busy, { status: 'running' });
    const names = new RegExp(`「${runs.STAGE_LABEL[busy]}」進行中`);
    for (const other of runs.STAGES) {
      await assert.rejects(
        runs.setStage(id, other, { status: 'running' }),
        refused(names),
        `${other} start while ${busy} runs`,
      );
      if (other === busy) continue;
      await assert.rejects(
        runs.setStage(id, other, { status: 'pending' }),
        refused(names),
        `${other} reset while ${busy} runs`,
      );
      await assert.rejects(
        loose(runs).completeStage(id, other, { x: 1 }),
        refused(names),
        `${other} finish while ${busy} runs`,
      );
      await assert.rejects(runs.discardStageFile(id, other), refused(names), `${other} discard while ${busy} runs`);
    }
    assert.equal(full(await runs.getRun(id)).run.stages[busy].status, 'running');
  }
});

test('the running step itself may write, the user may edit a result file, and other runs are not affected', async () => {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.setStage(id, 'analysis', { status: 'running' });
  const owner = { owner: 'analysis' as const };
  assert.ok(await runs.updateStageFile(id, 'analysis', () => analysisFile(), owner));
  assert.ok(await runs.setStage(id, 'summary', { status: 'pending' }, owner)); // 重新分析時作廢政見摘要
  await runs.discardStageFile(id, 'summary', owner);
  assert.deepEqual(
    await runs.updateStageFile(id, 'analysis', (cur) => (cur ? { ...cur, overrides: [['s0', 'other']] } : undefined)),
    analysisFile({ overrides: [['s0', 'other']] }),
  ); // 使用者改類別
  const { id: other } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.setStage(other, 'transcript', { status: 'running' });
  await runs.completeStage(other, 'transcript', { cues }, { owner: 'transcript' });
  assert.equal(full(await runs.getRun(other)).run.stages.transcript.status, 'done');
  assert.ok(await runs.completeStage(id, 'analysis', analysisFile(), owner));
  assert.equal(full(await runs.getRun(id)).run.stages.analysis.status, 'done');
});
