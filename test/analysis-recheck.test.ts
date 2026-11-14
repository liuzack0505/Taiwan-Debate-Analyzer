// 複查低信心的整條流程：Jev 的答案信心都很低，複查模型（假的）改選答案。
// 檢查：每一階段的順序（分類複查在回應連結之前）、答案放進欄位、Jev 的答案記在 recheck、花費加進連結花費、
// 取消再接續只問還沒問過的、沒有複查模型（沒有 OpenRouter 金鑰）就一個複查請求都不送、信心高的答案不問。
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, test } from 'vitest';
import { fakeLinkChat } from './helpers/links.ts';
import { splitUnits } from './helpers/units.ts';

// 假的 Jev：信心由 jevConf 決定；每題回第一個選項
let jevConf = 0.2;
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const { questions } = JSON.parse(body);
    const answers: Record<string, unknown> = {};
    for (const [k, q] of Object.entries(questions as Record<string, { type: string; criteria: Record<string, string> }>)) answers[k] = q.type === 'noul' ? { noul: 0.1 } : { choice: Object.keys(q.criteria)[0], confidence: jevConf, probabilities: {} };
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ usage: { input_tokens: 20 }, answers }));
  });
});
await new Promise<void>((r) => fake.listen(0, r));
process.env.JEV_ENDPOINT = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/systemone`;
process.env.TYPESAFE_API_KEY = 'test';
delete process.env.MOCK;
delete process.env.OPENROUTER_API_KEY;
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-recheck-')), 'data');
process.env.ANALYSIS_BATCH = '10';
after(() => fake.close());

const runs = await import('../src/lib/server/runs.ts');
type FullRun = import('../src/lib/server/runs.ts').FullRun;
type Cue = import('../src/lib/shared/types.ts').Cue;
type Candidate = import('../src/lib/shared/types.ts').Candidate;
const { startAnalysis } = await import('../src/lib/server/analysis.ts');
const links = await import('../src/lib/server/reply-links.ts');
const pointsMod = await import('../src/lib/server/discussion-points.ts');
const recheck = await import('../src/lib/server/recheck.ts');
const split = await import('../src/lib/server/unit-split.ts');

const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as { cues: Cue[]; candidates: { name: string; number?: number | null }[] };
const truth: string[] = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url), 'utf8'));
const candidates = sample.candidates.map((c, i): Candidate => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));

async function readyRun() {
  const { id } = await runs.createRun({ source: { kind: 'sample' } });
  await runs.completeStage(id, 'transcript', { cues: sample.cues });
  await runs.completeStage(id, 'speakers', { candidates, speakers: truth, corrections: [], segments: [] }, { candidates });
  await splitUnits(id);
  return id;
}
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 400; i++) {
    const g = await runs.getRun(id);
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const done = (g: FullRun) => g.run.stages.analysis.status === 'done';

// 假的複查模型：每個項目的每一題選「最後一個選項」（和 Jev 的第一個選項不一樣）；記下請求的順序
interface RecheckCall { kinds: string; ids: string[]; asked: Record<string, string[]> }
function fakeRecheck(order: string[]) {
  const calls: RecheckCall[] = [];
  const fn = async (messages: { content: unknown }[], opts: Record<string, unknown>) => {
    const parts = messages[1].content as { text: string }[];
    const items = JSON.parse(parts[1].text.split('\n').slice(1).join('\n')) as { id: string; questions: Record<string, { criteria: Record<string, string> }> }[];
    const kinds = Object.keys(items[0].questions).includes('answered') ? 'answers' : Object.keys(items[0].questions).includes('follow_up') ? 'followups' : 'labels';
    calls.push({ kinds, ids: items.map((i) => i.id), asked: Object.fromEntries(items.map((i) => [i.id, Object.keys(i.questions)])) });
    order.push(`recheck-${kinds}`);
    assert.equal(opts.temperature, null);
    return { content: JSON.stringify({ items: items.map((i) => ({ id: i.id, answers: Object.fromEntries(Object.entries(i.questions).map(([q, v]) => [q, Object.keys(v.criteria).at(-1)])) })) }), usage: { cost: 0.002 } };
  };
  return { fn, calls };
}

async function withModels<T>(order: string[], run: (rc: ReturnType<typeof fakeRecheck>) => Promise<T>): Promise<T> {
  const realLinks = links.deps.chatFn;
  const realPoints = pointsMod.deps.chatFn;
  const realSplit = split.deps.chatFn;
  const realRecheck = recheck.deps.chatFn;
  const fl = fakeLinkChat();
  links.deps.chatFn = async (m, o) => (order.push('links'), fl.fn(m, o as never)) as never;
  pointsMod.deps.chatFn = async () => (order.push('points'), { content: '{"points":[]}', usage: {} }) as never;
  const rc = fakeRecheck(order);
  recheck.deps.chatFn = rc.fn as never;
  process.env.OPENROUTER_API_KEY = 'test';
  try {
    return await run(rc);
  } finally {
    links.deps.chatFn = realLinks;
    pointsMod.deps.chatFn = realPoints;
    split.deps.chatFn = realSplit;
    recheck.deps.chatFn = realRecheck;
    delete process.env.OPENROUTER_API_KEY;
  }
}

test('low-confidence answers are chosen again; the label recheck runs before the reply links; Jev answers are kept; the cost is added', async () => {
  jevConf = 0.2;
  const id = await readyRun();
  const order: string[] = [];
  await withModels(order, async (rc) => {
    await startAnalysis(id);
    const g = await waitFor(id, done, 'done');
    const first = (k: string) => order.indexOf(k);
    assert.ok(first('recheck-labels') >= 0 && first('recheck-labels') < first('links'), 'labels are rechecked before the links');
    assert.ok(first('links') < first('points'));
    assert.equal(g.analysis.settings.recheckModel, 'anthropic/claude-haiku-5.5');
    assert.equal(g.analysis.settings.lowConfidence, 0.5);
    // 每個分類的五個欄位都問過：欄位是複查的答案，recheck 記著 Jev 的（第一個選項）
    const labels = new Map<string, Record<string, unknown>>(g.analysis.labels);
    assert.ok(labels.size > 0);
    for (const l of labels.values()) {
      const r = l.recheck as Record<string, string>;
      assert.deepEqual(Object.keys(r).sort(), ['defenseType', 'function', 'speechAct', 'target', 'topic']);
      assert.notEqual(l.function, r.function);
      assert.equal(l.functionConfidence, 0.2); // 信心是 Jev 的
    }
    // 判斷和追問：只要有，就問過
    for (const [, j] of g.analysis.judgments as [string, { recheck?: unknown; confidence: number }][]) assert.ok(j.recheck, 'judgment rechecked');
    for (const [, f] of g.analysis.followUps as [string, { recheck?: unknown }][]) assert.ok(f.recheck, 'follow-up rechecked');
    // 費用：每個複查請求 0.002，加進連結花費
    const asked = rc.calls.length;
    assert.ok(asked > 0);
    assert.ok(Math.abs(g.analysis.meta.linkCost - (asked * 0.002 + fakeCost(order))) < 1e-9);
    // 一個分類的一批：只問有信心問題的欄位，每批第一個請求單獨送（順序記錄裡 labels 在 links 之前）
    assert.ok(rc.calls[0].kinds === 'labels');
  });
});

// 回應連結請求的花費（假的連結模型每個請求 0.001）
const fakeCost = (order: string[]) => order.filter((x) => x === 'links').length * 0.001;

test('Jev answers above the threshold are not asked again', async () => {
  jevConf = 0.9;
  const id = await readyRun();
  const order: string[] = [];
  await withModels(order, async (rc) => {
    await startAnalysis(id);
    const g = await waitFor(id, done, 'done');
    assert.equal(rc.calls.length, 0);
    for (const [, l] of g.analysis.labels as [string, { recheck?: unknown }][]) assert.equal(l.recheck, undefined);
  });
});

test('without a recheck model (no OpenRouter key) no recheck is sent and no recheck key is written', async () => {
  jevConf = 0.2;
  const id = await readyRun();
  await startAnalysis(id);
  const g = await waitFor(id, done, 'done');
  assert.equal(g.analysis.settings.recheckModel, null);
  for (const [, l] of g.analysis.labels as [string, { recheck?: unknown }][]) assert.equal(l.recheck, undefined);
  for (const [, j] of g.analysis.judgments as [string, { recheck?: unknown }][]) assert.equal(j.recheck, undefined);
});

test('a continue after a failed recheck asks only what was not asked yet', async () => {
  jevConf = 0.2;
  const id = await readyRun();
  const order: string[] = [];
  await withModels(order, async (rc) => {
    // 第二批之後的請求都失敗：分析失敗，第一批的答案已經存了
    const real = recheck.deps.chatFn;
    let n = 0;
    recheck.deps.chatFn = (async (m: never, o: never) => {
      if (++n > 1) throw new Error('boom');
      return (real as never as (m: unknown, o: unknown) => unknown)(m, o);
    }) as never;
    await startAnalysis(id);
    const failed = await waitFor(id, (g) => g.run.stages.analysis.status === 'failed', 'failed');
    const savedAsked = (failed.analysis.labels as [string, { recheck?: unknown }][]).filter(([, l]) => l.recheck).length;
    assert.ok(savedAsked > 0 && savedAsked < failed.analysis.labels.length);
    recheck.deps.chatFn = real;
    const before = rc.calls.length;
    await startAnalysis(id, { mode: 'continue' });
    const g = await waitFor(id, done, 'done after continue');
    const askedAgain = new Set(rc.calls.slice(before).filter((c) => c.kinds === 'labels').flatMap((c) => c.ids));
    const firstBatch = new Set((failed.analysis.labels as [string, { recheck?: unknown }][]).filter(([, l]) => l.recheck).map(([k]) => k));
    for (const k of firstBatch) assert.ok(!askedAgain.has(k), `${k} was already asked`);
    for (const [, l] of g.analysis.labels as [string, { recheck?: unknown }][]) assert.ok(l.recheck);
  });
});
