import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, test } from 'vitest';
import { fakeLinkChat } from './helpers/links.ts';
import { splitUnits } from './helpers/units.ts';

// 假的 Jev：數「句尾」問題有沒有被問（不該有）；分類問題每題回第一個選項
let endCalls = 0;
let classifyBodies: { context_after: string[]; context_before?: string[] }[] = [];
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
  await splitUnits(id); // 分析要先切好單位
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

test('a new analysis uses units 4, saves the grouping, and never asks Jev where sentences end', async () => {
  endCalls = 0;
  classifyBodies = [];
  const id = await readyRun();
  await startAnalysis(id);
  const g = await waitFor(id, status('done'), 'done');
  assert.equal(endCalls, 0);
  assert.equal(g.analysis.units, 4);
  assert.equal(g.analysis.ends, undefined);
  assert.equal(g.analysis.marks, undefined);
  // 沒有 OpenRouter 金鑰：每一輪都退回一句一個單位，記下來
  assert.ok(Array.isArray(g.analysis.groups) && g.analysis.groups.length > 0);
  assert.equal(g.analysis.split.model, null);
  assert.equal(g.analysis.split.fallback, g.analysis.split.turns);
  const again = buildItems({ transcript, speakers, groups: g.analysis.groups });
  assert.equal(g.analysis.labels.length, again.items.length);
  assert.equal(g.analysis.fingerprint, again.fingerprint);
  // 重建兩次（瀏覽器和伺服器各一次）得到一樣的單位，分類請求帶著前後的單位
  assert.deepEqual(buildItems({ transcript, speakers, groups: g.analysis.groups }).sents.map((s) => [s.id, s.text]), again.sents.map((s) => [s.id, s.text]));
  assert.deepEqual(again.sents.map((s) => s.text), buildItems({ transcript, speakers }).sents.map((s) => s.text)); // 退回時和句子一樣
  const classifyOnly = classifyBodies.filter((b) => 'context_before' in b); // 後面幾個階段的請求沒有前後文
  assert.ok(classifyOnly.length > 0);
  assert.ok(classifyOnly.every((b) => Array.isArray(b.context_after) && b.context_after.length <= 2));
  assert.ok(classifyOnly.some((b) => b.context_after.length === 2));
  assert.equal(g.run.stages.analysis.progress, undefined);
  // 每個單位都在強標點結束（沒有標點的最後一個除外）或換講者
  assert.ok(again.sents.slice(0, -1).every((s, i) => /[。？！]$/.test(s.text) || again.sents[i + 1].speaker !== s.speaker));
});

test('continuing a cancelled units-4 analysis keeps units 4 and the same units', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress!.done! > 0, 'first batch');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.complete, false);
  assert.equal(mid.analysis.units, 4);
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done after continue');
  assert.equal(g.analysis.units, 4);
  assert.deepEqual(g.analysis.groups, mid.analysis.groups);
  assert.equal(g.analysis.labels.length, buildItems({ transcript, speakers, groups: g.analysis.groups }).items.length);
  assert.equal(endCalls, 0);
});

test('a transcript without sentence punctuation cannot start a new analysis', async () => {
  const plain = { cues: sample.cues.map((c) => ({ ...c, text: c.text.replace(/[。，？！、；：]/g, '') })) };
  const id = await readyRun(plain);
  await assert.rejects(startAnalysis(id), (e: Error & { status?: number }) => e.status === 409 && /沒有標點.*來源/.test(e.message));
  assert.equal((await runs.getRun(id)).run.stages.analysis.status, 'pending');
});

test('with a language model, turns are split once; a continued analysis reuses the saved grouping and asks no more', async () => {
  const split = await import('../src/lib/server/unit-split.ts');
  const links = await import('../src/lib/server/reply-links.ts');
  const real = split.deps.chatFn;
  const realLinks = links.deps.chatFn;
  const fakeLinks = fakeLinkChat();
  links.deps.chatFn = fakeLinks.fn; // 有金鑰、不是模擬模式：回應連結也會問模型
  const pointsMod = await import('../src/lib/server/discussion-points.ts');
  const realPoints = pointsMod.deps.chatFn;
  pointsMod.deps.chatFn = async () => ({ content: '{"points":[]}', usage: {} }) as never; // 討論點也會問模型
  let calls = 0;
  // 假的模型：每兩段一個單位（和句子切法不一樣，才看得出來用的是模型的分組）
  split.deps.chatFn = async (messages) => {
    calls++;
    const ids = [...messages[1].content.matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));
    const units: number[][] = [];
    for (let k = 0; k < ids.length; k += 2) units.push([ids[k], ids[Math.min(k + 1, ids.length - 1)]]);
    return JSON.stringify({ units });
  };
  process.env.OPENROUTER_API_KEY = 'test';
  try {
    const id = await readyRun();
    await startAnalysis(id);
    await waitFor(id, (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress!.done! > 0, 'first batch');
    cancelAnalysis(id);
    const mid = await waitFor(id, status('failed'), 'cancelled');
    const asked = calls;
    assert.ok(asked > 0);
    assert.equal(mid.analysis.split.fallback, 0);
    const units = buildItems({ transcript, speakers, groups: mid.analysis.groups });
    assert.notDeepEqual(units.sents.map((s) => s.text), buildItems({ transcript, speakers }).sents.map((s) => s.text)); // 用的是模型的分組，不是句子
    await startAnalysis(id, { mode: 'continue' });
    const g = await waitFor(id, status('done'), 'done after continue');
    assert.equal(calls, asked); // 接續不再切
    assert.deepEqual(g.analysis.groups, mid.analysis.groups);
    assert.equal(g.analysis.labels.length, units.items.length);
    assert.equal(fakeLinks.calls.length, new Set(units.sents.filter((x, k, all) => x.speaker.startsWith('c') && all[k - 1]?.speaker !== x.speaker).map((x) => x.id)).size); // 每一輪候選人的發言問一次
  } finally {
    split.deps.chatFn = real;
    links.deps.chatFn = realLinks;
    pointsMod.deps.chatFn = realPoints;
    delete process.env.OPENROUTER_API_KEY;
  }
});


test('a running analysis keeps the settings it started with and saves them; the next analysis uses the saved settings page values', async () => {
  const id = await readyRun();
  classifyBodies = [];
  process.env.CONTEXT_BEFORE = '1';
  await startAnalysis(id, { mode: 'restart' });
  process.env.CONTEXT_BEFORE = '3'; // 分析跑到一半改了設定：這次分析不換
  const g = await waitFor(id, (x) => x.run.stages.analysis.status === 'done', 'done');
  assert.equal(g.analysis.settings.contextBefore, 1);
  assert.equal(g.analysis.settings.batch, 10);
  assert.ok(classifyBodies.every((b) => (b.context_before ?? []).length <= 1), 'every request used one sentence of context');
  classifyBodies = [];
  await startAnalysis(id, { mode: 'restart' });
  const g2 = await waitFor(id, (x) => x.run.stages.analysis.status === 'done', 'done again');
  assert.equal(g2.analysis.settings.contextBefore, 3);
  assert.ok(classifyBodies.some((b) => (b.context_before ?? []).length === 3));
  delete process.env.CONTEXT_BEFORE;
});

test('the merge length is kept with the units: a changed setting does not change the units of a saved analysis', async () => {
  const id = await readyRun();
  await startAnalysis(id, { mode: 'restart' });
  const g = await waitFor(id, (x) => x.run.stages.analysis.status === 'done', 'done');
  assert.equal(g.units.minUnitChars, 10);
  assert.equal(g.analysis.settings.minUnitChars, 10);
  const { savedBuild } = await import('../src/lib/server/analysis.ts');
  const ids = (minChars?: number) => buildItems({ transcript, speakers, groups: g.analysis.groups, ...savedBuild(g.analysis), ...(minChars === undefined ? {} : { minChars }) }).items.map((i) => i.id + i.text);
  process.env.MIN_UNIT_CHARS = '30';
  assert.deepEqual(ids(), ids(10), 'rebuilt with the saved value, not the new setting');
  assert.notDeepEqual(ids(30), ids(10), 'the setting would change the units');
  delete process.env.MIN_UNIT_CHARS;
});

test('reply links: the first turn goes alone, then the others; the cost is saved; a failed turn stops the job and continue sends only the turns without links', async () => {
  const links = await import('../src/lib/server/reply-links.ts');
  const { SpeakerError } = await import('../src/lib/server/speakers.ts');
  const realLinks = links.deps.chatFn;
  // 討論點：一個請求，整場逐字稿；第一次失敗（分析失敗），接續時只再送這一個請求
  const pointsMod = await import('../src/lib/server/discussion-points.ts');
  const realPoints = pointsMod.deps.chatFn;
  const pointCalls: { transcript: string; extra: unknown }[] = [];
  let pointAnswer: (() => string) | null = null;
  pointsMod.deps.chatFn = async (messages, opts) => {
    pointCalls.push({ transcript: String(messages[1].content), extra: opts.extra });
    if (!pointAnswer) throw new SpeakerError('模型沒有回傳內容：finish_reason=length');
    return { content: pointAnswer(), usage: { cost: 0.01 } } as never;
  };
  const id = await readyRun(); // 單位：沒有金鑰，一句一個單位
  process.env.OPENROUTER_API_KEY = 'test';
  process.env.LINK_CONCURRENCY = '3';
  try {
    let active = 0;
    let firstAlone = true;
    let n = 0;
    const good = fakeLinkChat(() => [], 0.002);
    links.deps.chatFn = async (messages, opts) => {
      const k = n++;
      if (k === 0 && active) firstAlone = false;
      if (k > 0 && active && n === 2) firstAlone = false;
      active++;
      try {
        await new Promise((r) => setTimeout(r, k === 0 ? 40 : 5));
        if (k === 4) throw new SpeakerError('OpenRouter 回傳 500（流量限制或暫時故障）');
        return await good.fn(messages, opts);
      } finally {
        active--;
      }
    };
    await startAnalysis(id);
    const failed = await waitFor(id, status('failed'), 'link failure');
    assert.match(failed.run.stages.analysis.error ?? '', /OpenRouter 回傳 500/);
    assert.ok(firstAlone, 'the first turn is sent before the others');
    assert.equal(good.calls[0].opts.temperature, null); // 和量測一樣：不送 temperature
    assert.deepEqual(good.calls[0].opts.extra, { max_tokens: 8000, usage: { include: true } });
    const saved = new Map<string, string | null>(failed.analysis.replies);
    const built = buildItems({ transcript, speakers, groups: failed.analysis.groups });
    const turns = links.candidateTurns(built.sents);
    const doneTurns = turns.filter((t) => t.every((u) => saved.has(u.id)));
    assert.ok(doneTurns.length >= 1 && doneTurns.length < turns.length, `${doneTurns.length} of ${turns.length} turns saved`);
    assert.ok(failed.analysis.hostActs.length > 0, 'host acts are saved');

    const again = fakeLinkChat(() => [], 0.002);
    links.deps.chatFn = again.fn;
    await startAnalysis(id, { mode: 'continue' });
    // 連結都做完了，討論點的請求失敗：分析失敗，連結留著，沒有討論點
    const noPoints = await waitFor(id, status('failed'), 'point failure');
    assert.match(noPoints.run.stages.analysis.error ?? '', /finish_reason=length/);
    assert.equal(pointCalls.length, 1);
    assert.match(pointCalls[0].transcript, /^整場辯論的逐字稿：\n\n## 段落：/);
    assert.deepEqual(pointCalls[0].extra, { max_tokens: 40000, reasoning: { max_tokens: 12000 }, usage: { include: true } });
    assert.equal('points' in noPoints.analysis, false);
    assert.equal(new Map(noPoints.analysis.replies).size, built.items.length);
    assert.equal(again.calls.length, turns.length - doneTurns.length); // 只送沒有連結的輪次
    // 再接續：連結一輪都不再送，討論點的請求再送一次；兩個候選人的單位做成一個討論點
    const cands = built.sents.filter((u) => /^c\d+$/.test(u.speaker));
    const pair = [cands[0], cands.find((u) => u.speaker !== cands[0].speaker)!].map((u) => u.id);
    pointAnswer = () => JSON.stringify({ points: [{ title: '第一件事', units: pair }] });
    await startAnalysis(id, { mode: 'continue' });
    const g = await waitFor(id, status('done'), 'done after continue');
    assert.equal(pointCalls.length, 2);
    assert.deepEqual(g.analysis.points, [{ id: 'p1', title: '第一件事', units: pair }]);
    assert.equal(again.calls.length, turns.length - doneTurns.length);
    assert.deepEqual(new Set(again.calls.flatMap((c) => c.ids)), new Set(turns.filter((t) => !doneTurns.includes(t)).flatMap((t) => t.map((u) => u.id))));
    assert.equal(new Map(g.analysis.replies).size, built.items.length);
    assert.equal(g.analysis.meta.linkModel, 'anthropic/claude-haiku-5.5');
    assert.ok(Math.abs(g.analysis.meta.linkCost - 0.002 * (good.calls.length + again.calls.length) - 0.01) < 1e-9, `cost ${g.analysis.meta.linkCost}`); // 連結的請求加上討論點的請求
    assert.equal('links' in g.analysis, false);
  } finally {
    links.deps.chatFn = realLinks;
    pointsMod.deps.chatFn = realPoints;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.LINK_CONCURRENCY;
  }
});
