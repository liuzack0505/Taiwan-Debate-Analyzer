import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// 假的 Jev：句尾問題依 cue 文字長度的奇偶回機率；分類問題每題回第一個選項。可以讓句尾問題失敗
let endCalls = 0;
let classifyBodies = [];
let failEnds = false;
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const { state, questions } = JSON.parse(body);
    res.setHeader('content-type', 'application/json');
    if (questions.sentence_end) {
      assert.ok(questions.punctuation, '句尾和標點在同一個請求裡問');
      endCalls++;
      if (failEnds) return res.writeHead(500).end('boom');
      const p = state.sentence.length % 2 === 0 ? 0.9 : 0.3;
      return res.end(JSON.stringify({ usage: { input_tokens: 10 }, answers: { punctuation: { choice: p > 0.5 ? 'period' : 'comma', confidence: 0.8 }, sentence_end: { choice: p > 0.5 ? 'ends' : 'continues', confidence: p, probabilities: { ends: p, continues: 1 - p } } } }));
    }
    classifyBodies.push(state);
    const answers = {};
    for (const [k, q] of Object.entries(questions)) answers[k] = q.type === 'noul' ? { noul: 0.1 } : { choice: Object.keys(q.criteria)[0], confidence: 0.9, probabilities: {} };
    res.end(JSON.stringify({ usage: { input_tokens: 20 }, answers }));
  });
});
await new Promise((r) => fake.listen(0, r));
process.env.JEV_ENDPOINT = `http://127.0.0.1:${fake.address().port}/v1/systemone`;
process.env.TYPESAFE_API_KEY = 'test';
delete process.env.MOCK;
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-ends-')), 'data');
process.env.ANALYSIS_BATCH = '10';
process.env.ANALYSIS_BATCH_DELAY_MS = '40';
after(() => fake.close());

const runs = await import('../lib/runs.js');
const { buildItems, startAnalysis, cancelAnalysis } = await import('../lib/analysis.js');
const { readFileSync: rf } = await import('node:fs');
const sample = JSON.parse(rf(new URL('../public/sample.json', import.meta.url)));
const truth = JSON.parse(rf(new URL('../scripts/sample-truth.json', import.meta.url)));
const candidates = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
const transcript = { cues: sample.cues };
const speakers = { candidates, speakers: truth, corrections: [], segments: [] };
const nonEmpty = sample.cues.filter((c) => c.text.trim()).length;

async function readyRun() {
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  return id;
}
async function waitFor(id, pred, what) {
  for (let i = 0; i < 300; i++) {
    const g = await runs.getRun(id);
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const status = (s) => (g) => g.run.stages.analysis.status === s;

test('a new analysis asks Jev for the sentence ends, saves units 2 and the probabilities, and classifies those units', async () => {
  endCalls = 0;
  classifyBodies = [];
  const id = await readyRun();
  await startAnalysis(id);
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(endCalls, nonEmpty);
  assert.equal(g.analysis.units, 2);
  assert.equal(g.analysis.ends.length, sample.cues.length);
  assert.equal(g.analysis.marks.length, sample.cues.length);
  assert.ok(g.analysis.marks.every((m) => ['', '，', '。'].includes(m)));
  assert.ok(g.analysis.ends.every((p) => p >= 0 && p <= 1));
  const again = buildItems({ transcript, speakers, units: 2, ends: g.analysis.ends, marks: g.analysis.marks });
  assert.equal(g.analysis.labels.length, again.items.length);
  assert.equal(g.analysis.fingerprint, again.fingerprint);
  // 重建兩次（瀏覽器和伺服器各一次）得到一樣的單位
  const twice = buildItems({ transcript, speakers, units: 2, ends: g.analysis.ends, marks: g.analysis.marks });
  const plain = buildItems({ transcript, speakers, units: 2, ends: g.analysis.ends }); // 沒有標點：單位、id、指紋一樣
  assert.equal(plain.fingerprint, again.fingerprint);
  assert.ok(again.sents.some((s) => /[，。]/.test(s.display)) && plain.sents.every((s) => s.display === undefined));
  assert.deepEqual(twice.sents.map((s) => [s.id, s.text]), again.sents.map((s) => [s.id, s.text]));
  // 分類請求帶著後面的單位
  assert.ok(classifyBodies.every((b) => Array.isArray(b.context_after) && b.context_after.length <= 2));
  assert.ok(classifyBodies.some((b) => b.context_after.length === 2));
  assert.equal(g.run.stages.analysis.progress, undefined);
});

test('continuing a cancelled analysis does not ask for the sentence ends again and keeps the same units', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress.done > 0, 'first batch');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.complete, false);
  assert.equal(mid.analysis.units, 2);
  const ends = mid.analysis.ends;
  const before = endCalls;
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done after continue');
  assert.equal(endCalls, before);
  assert.deepEqual(g.analysis.ends, ends);
  assert.equal(g.analysis.units, 2);
  assert.equal(g.analysis.labels.length, buildItems({ transcript, speakers, units: 2, ends }).items.length);
});

test('a failed sentence-end phase fails the analysis, saves nothing, and a restart works', async () => {
  const id = await readyRun();
  failEnds = true;
  await startAnalysis(id);
  const g = await waitFor(id, status('failed'), 'failed');
  failEnds = false;
  assert.equal(g.analysis, null);
  assert.match(g.run.stages.analysis.error, /Jev|500/);
  await assert.rejects(startAnalysis(id, { mode: 'continue' }), /沒有可以接續/);
  await startAnalysis(id);
  const ok = await waitFor(id, status('done'), 'done after restart');
  assert.equal(ok.analysis.units, 2);
});

test('an analysis saved without units is read as version 1: it continues without a 409 and keeps its labels on the same text', async () => {
  const id = await readyRun();
  const v1 = buildItems({ transcript, speakers });
  const some = v1.items.slice(0, 10);
  const label = (it) => [it.id, { id: it.id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, hasEvidence: 0, isPromise: 0 }];
  await runs.setStage(id, 'analysis', { status: 'running' });
  await runs.updateStageFile(id, 'analysis', () => ({ candidates, labels: some.map(label), links: [], overrides: [], meta: { mode: 'jev', tokens: 5 }, complete: false, fingerprint: v1.fingerprint }));
  await runs.setStage(id, 'analysis', { status: 'failed', error: 'x' });
  const before = endCalls;
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(endCalls, before, 'a version 1 analysis never asks for ends');
  assert.equal(g.analysis.units, 1);
  assert.equal(g.analysis.ends, undefined);
  assert.equal(g.analysis.labels.length, v1.items.length);
  assert.deepEqual(g.analysis.labels.slice(0, 10).map(([i]) => i), some.map((i) => i.id));
  // 再重跑一次就用最新版
  await startAnalysis(id);
  const g2 = await waitFor(id, status('done'), 'restart done');
  assert.equal(g2.analysis.units, 2);
});
