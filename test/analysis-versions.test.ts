import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, test } from 'vitest';

// 假的 Jev：數「句尾」問題有沒有被問（不該有）；分類問題每題回第一個選項
let endCalls = 0;
let classifyBodies: { context_after: string[] }[] = [];
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const { state, questions } = JSON.parse(body);
    res.setHeader('content-type', 'application/json');
    if (questions.sentence_end || questions.punctuation) endCalls++;
    classifyBodies.push(state);
    const answers: Record<string, unknown> = {};
    for (const [k, q] of Object.entries(questions as Record<string, { type: string; criteria: Record<string, string> }>)) answers[k] = q.type === 'noul' ? { noul: 0.1 } : { choice: Object.keys(q.criteria)[0], confidence: 0.9, probabilities: {} };
    res.end(JSON.stringify({ usage: { input_tokens: 20 }, answers }));
  });
});
await new Promise<void>((r) => fake.listen(0, r));
process.env.JEV_ENDPOINT = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/systemone`;
process.env.TYPESAFE_API_KEY = 'test';
delete process.env.MOCK;
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-versions-')), 'data');
process.env.ANALYSIS_BATCH = '10';
process.env.ANALYSIS_BATCH_DELAY_MS = '40';
after(() => fake.close());

const runs = await import('../src/lib/server/runs.ts');
type FullRun = import('../src/lib/server/runs.ts').FullRun;
type Cue = import('../src/lib/shared/types.ts').Cue;
type Candidate = import('../src/lib/shared/types.ts').Candidate;
const { buildItems, startAnalysis, cancelAnalysis } = await import('../src/lib/server/analysis.ts');
const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as { cues: Cue[]; candidates: { name: string; number?: number | null }[]; speakers: string[] };
const truth: string[] = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url), 'utf8'));
const candidates = sample.candidates.map((c, i): Candidate => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
const transcript = { cues: sample.cues };
const speakers = { candidates, speakers: truth, corrections: [], segments: [] };

async function readyRun(tr = transcript) {
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', tr);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  return id;
}
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 300; i++) {
    const g = await runs.getRun(id);
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const status = (s: string) => (g: FullRun) => g.run.stages.analysis.status === s;
const label = (it: { id: string }) => [it.id, { id: it.id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, hasEvidence: 0.1, isPromise: 0.1 }];
// 存一份「做到一半」的舊分析
async function savePartial(id: string, analysis: Record<string, unknown>) {
  await runs.setStage(id, 'analysis', { status: 'running' });
  await runs.updateStageFile(id, 'analysis', () => ({ candidates, links: [], overrides: [], meta: { mode: 'jev', tokens: 5 }, complete: false, ...analysis }));
  await runs.setStage(id, 'analysis', { status: 'failed', error: 'x' });
}

test('a new analysis uses units 3 and never asks Jev where sentences end', async () => {
  endCalls = 0;
  classifyBodies = [];
  const id = await readyRun();
  await startAnalysis(id);
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(endCalls, 0);
  assert.equal(g.analysis.units, 3);
  assert.equal(g.analysis.ends, undefined);
  assert.equal(g.analysis.marks, undefined);
  const again = buildItems({ transcript, speakers, units: 3 });
  assert.equal(g.analysis.labels.length, again.items.length);
  assert.equal(g.analysis.fingerprint, again.fingerprint);
  // 重建兩次（瀏覽器和伺服器各一次）得到一樣的單位，分類請求帶著前後的單位
  assert.deepEqual(buildItems({ transcript, speakers, units: 3 }).sents.map((s) => [s.id, s.text]), again.sents.map((s) => [s.id, s.text]));
  assert.ok(classifyBodies.every((b) => Array.isArray(b.context_after) && b.context_after.length <= 2));
  assert.ok(classifyBodies.some((b) => b.context_after.length === 2));
  assert.equal(g.run.stages.analysis.progress, undefined);
  // 每個單位都在強標點結束（沒有標點的最後一個除外）或換講者
  assert.ok(again.sents.slice(0, -1).every((s, i) => /[。？！]$/.test(s.text) || again.sents[i + 1].speaker !== s.speaker));
});

test('continuing a cancelled units-3 analysis keeps units 3 and the same sentences', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress!.done! > 0, 'first batch');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.complete, false);
  assert.equal(mid.analysis.units, 3);
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done after continue');
  assert.equal(g.analysis.units, 3);
  assert.equal(g.analysis.labels.length, buildItems({ transcript, speakers, units: 3 }).items.length);
  assert.equal(endCalls, 0);
});

test('an analysis saved with units 2 continues with its saved probabilities, makes no sentence-end request, and a restart moves to units 3', async () => {
  const id = await readyRun();
  const ends = sample.cues.map((_: Cue, i: number) => (i % 3 === 0 ? 0.9 : 0.3));
  const marks = sample.cues.map((_: Cue, i: number) => (i % 3 === 0 ? '。' : ''));
  const v2 = buildItems({ transcript, speakers, units: 2, ends, marks });
  await savePartial(id, { labels: v2.items.slice(0, 10).map(label), fingerprint: v2.fingerprint, units: 2, ends, marks });
  const before = endCalls;
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(endCalls, before);
  assert.equal(g.analysis.units, 2);
  assert.deepEqual(g.analysis.ends, ends);
  assert.deepEqual(g.analysis.marks, marks);
  assert.equal(g.analysis.labels.length, v2.items.length);
  assert.deepEqual(g.analysis.labels.slice(0, 10).map(([i]: [string]) => i), v2.items.slice(0, 10).map((i) => i.id));
  await startAnalysis(id);
  const g2 = await waitFor(id, status('done'), 'restart done');
  assert.equal(g2.analysis.units, 3);
  assert.equal(g2.analysis.ends, undefined);
});

test('a units-2 analysis without its probabilities cannot be continued', async () => {
  const id = await readyRun();
  const v1 = buildItems({ transcript, speakers });
  await savePartial(id, { labels: v1.items.slice(0, 5).map(label), fingerprint: v1.fingerprint, units: 2 });
  await assert.rejects(startAnalysis(id, { mode: 'continue' }), /缺少句尾資料/);
});

test('an analysis saved without units is read as version 1: it continues keeping its labels on the same text, and a restart uses units 3', async () => {
  const id = await readyRun();
  const v1 = buildItems({ transcript, speakers });
  const some = v1.items.slice(0, 10);
  await savePartial(id, { labels: some.map(label), fingerprint: v1.fingerprint });
  const before = endCalls;
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(endCalls, before);
  assert.equal(g.analysis.units, 1);
  assert.equal(g.analysis.ends, undefined);
  assert.equal(g.analysis.labels.length, v1.items.length);
  assert.deepEqual(g.analysis.labels.slice(0, 10).map(([i]: [string]) => i), some.map((i) => i.id));
  await startAnalysis(id);
  const g2 = await waitFor(id, status('done'), 'restart done');
  assert.equal(g2.analysis.units, 3);
});

test('a transcript without sentence punctuation cannot start a new analysis, but its older analysis can still be continued', async () => {
  const plain = { cues: sample.cues.map((c) => ({ ...c, text: c.text.replace(/[。，？！、；：]/g, '') })) };
  const id = await readyRun(plain);
  await assert.rejects(startAnalysis(id), (e: Error & { status?: number }) => e.status === 409 && /沒有標點.*來源/.test(e.message));
  assert.equal((await runs.getRun(id)).run.stages.analysis.status, 'pending');
  const v1 = buildItems({ transcript: plain, speakers });
  await savePartial(id, { labels: v1.items.slice(0, 10).map(label), fingerprint: v1.fingerprint });
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(g.analysis.units, 1);
  assert.equal(g.analysis.labels.length, v1.items.length);
});
