import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, test } from 'vitest';
import { fakeExchangeChat, pointsAsk } from '../../helpers/exchange-chat.ts';
import { splitUnits } from '../../helpers/units.ts';
import { full, speakersFile } from '../../helpers/saved-run.ts';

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
    for (const [k, q] of Object.entries(
      questions as Record<string, { type: string; criteria: Record<string, string> }>,
    ))
      answers[k] =
        q.type === 'noul' ? { noul: 0.1 } : { choice: Object.keys(q.criteria)[0], confidence: 0.9, probabilities: {} };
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

const runs = await import('#lib/server/runs.ts');
const { fakeModel, routeModel, textOf } = await import('../../helpers/model.ts');
type Routes = Parameters<typeof routeModel>[0];
const routes: Routes = {};
fakeModel(routeModel(routes));
type FullRun = import('../../helpers/saved-run.ts').FullRun;
type Cue = import('#lib/definition/type/cue.ts').Cue;
type Candidate = import('#lib/definition/type/speaker.ts').Candidate;
const { buildItems, startAnalysis } = await import('#lib/server/analysis/analysis-job.ts');
const { cancelJob } = await import('#lib/server/stage-jobs.ts');
const cancelAnalysis = (id: string) => cancelJob(id, 'analysis');
const sample = JSON.parse(readFileSync(new URL('../../../static/sample.json', import.meta.url), 'utf8')) as {
  cues: Cue[];
  candidates: { name: string; number?: number | null }[];
  speakers: string[];
};
const truth: string[] = JSON.parse(
  readFileSync(new URL('../../../scripts/sample-truth.json', import.meta.url), 'utf8'),
);
const candidates = sample.candidates.map(
  (c, i): Candidate => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }),
);
const transcript = { cues: sample.cues };
const speakers = speakersFile({ candidates, speakers: truth });

async function readyRun(tr = transcript, kind: 'sample' | 'youtube' = 'sample') {
  const { id } = await runs.createRun({ source: { kind } });
  await runs.completeStage(id, 'transcript', tr);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  await splitUnits(id); // 分析要先切好單位
  return id;
}
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 300; i++) {
    const g = full(await runs.getRun(id));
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
  const raw = g.analysis as unknown as Record<string, unknown>;
  assert.deepEqual([raw.units, raw.ends, raw.marks], [undefined, undefined, undefined]);
  assert.ok(Array.isArray(g.analysis.groups) && g.analysis.groups.length > 0);
  assert.equal(g.analysis.split!.model, null);
  assert.equal(g.analysis.split!.fallback, g.analysis.split!.turns);
  const again = buildItems({ transcript, speakers, groups: g.analysis.groups });
  assert.equal(g.analysis.labels.length, again.items.length);
  assert.equal(g.analysis.fingerprint, again.fingerprint);
  assert.deepEqual(
    buildItems({ transcript, speakers, groups: g.analysis.groups }).sents.map((s) => [s.id, s.text]),
    again.sents.map((s) => [s.id, s.text]),
  );
  assert.deepEqual(
    again.sents.map((s) => s.text),
    buildItems({ transcript, speakers }).sents.map((s) => s.text),
  );
  const classifyOnly = classifyBodies.filter((b) => 'context_before' in b);
  assert.ok(classifyOnly.length > 0);
  assert.ok(classifyOnly.every((b) => Array.isArray(b.context_after) && b.context_after.length <= 2));
  assert.ok(classifyOnly.some((b) => b.context_after.length === 2));
  assert.equal(g.run.stages.analysis.progress, undefined);
  assert.ok(
    again.sents.slice(0, -1).every((s, i) => /[。？！]$/.test(s.text) || again.sents[i + 1].speaker !== s.speaker),
  );
});

test('continuing a cancelled units-4 analysis keeps units 4 and the same units', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(
    id,
    (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress!.done! > 0,
    'first batch',
  );
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.complete, false);
  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done after continue');
  assert.deepEqual(g.analysis.groups, mid.analysis.groups);
  assert.equal(g.analysis.labels.length, buildItems({ transcript, speakers, groups: g.analysis.groups }).items.length);
  assert.equal(endCalls, 0);
});

test('a transcript without sentence punctuation cannot start a new analysis', async () => {
  const plain = { cues: sample.cues.map((c) => ({ ...c, text: c.text.replace(/[。，？！、；：]/g, '') })) };
  const id = await readyRun(plain);
  await assert.rejects(
    startAnalysis(id),
    (e: Error & { status?: number }) => e.status === 409 && /沒有標點.*來源/.test(e.message),
  );
  assert.equal(full(await runs.getRun(id)).run.stages.analysis.status, 'pending');
});

test('with a language model, turns are split once; a continued analysis reuses the saved grouping and asks no more', async () => {
  const split = await import('#lib/server/unit-split.ts');
  const links = await import('#lib/server/analysis/exchange-pass.ts');
  const real = routes.split;
  const realLinks = routes.links;
  const fakeLinks = fakeExchangeChat();
  routes.links = fakeLinks.fn; // 有金鑰、不是模擬模式：找交鋒也會問模型（都回答沒有連線：沒有討論線，就不會問標題）
  let calls = 0;
  // 假的模型：每兩段一個單位（和句子切法不一樣，才看得出來用的是模型的分組）
  routes.split = async (messages) => {
    calls++;
    const ids = [...textOf(messages[1]).matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));
    const units: number[][] = [];
    for (let k = 0; k < ids.length; k += 2) units.push([ids[k], ids[Math.min(k + 1, ids.length - 1)]]);
    return JSON.stringify({ units });
  };
  process.env.OPENROUTER_API_KEY = 'test';
  try {
    const id = await readyRun();
    await startAnalysis(id);
    await waitFor(
      id,
      (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress!.done! > 0,
      'first batch',
    );
    cancelAnalysis(id);
    const mid = await waitFor(id, status('failed'), 'cancelled');
    const asked = calls;
    assert.ok(asked > 0);
    assert.equal(mid.analysis.split!.fallback, 0);
    const units = buildItems({ transcript, speakers, groups: mid.analysis.groups });
    assert.notDeepEqual(
      units.sents.map((s) => s.text),
      buildItems({ transcript, speakers }).sents.map((s) => s.text),
    );
    await startAnalysis(id, { mode: 'continue' });
    const g = await waitFor(id, status('done'), 'done after continue');
    assert.equal(calls, asked);
    assert.deepEqual(g.analysis.groups, mid.analysis.groups);
    assert.equal(g.analysis.labels.length, units.items.length);
    assert.equal(fakeLinks.calls.length, links.exchangeIndex(units.sents, units.cues.length).turns.length);
    assert.deepEqual(g.analysis.points, []);
  } finally {
    routes.split = real;
    routes.links = realLinks;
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
  assert.ok(
    classifyBodies.every((b) => (b.context_before ?? []).length <= 1),
    'every request used one sentence of context',
  );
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
  const { unitsAsAnalysed } = await import('#lib/rule/saved-run.ts');
  const ids = (minChars: number) =>
    buildItems({ transcript, speakers, groups: g.analysis.groups, minChars }).sents.map((u) => u.id + u.text);
  process.env.MIN_UNIT_CHARS = '30';
  assert.deepEqual(
    unitsAsAnalysed(g).map((u) => u.id + u.text),
    ids(10),
    'rebuilt with the saved value, not the new setting',
  );
  assert.notDeepEqual(ids(30), ids(10), 'the setting would change the units');
  delete process.env.MIN_UNIT_CHARS;
});

test('the exchange pass: the first turn goes alone, then the others; the cost is saved; a failed turn stops the job and continue sends only the turns without links', async () => {
  const links = await import('#lib/server/analysis/exchange-pass.ts');
  const { exchangeView } = await import('#lib/rule/exchanges.ts');
  const { ModelCallError } = await import('#lib/server/model-call.ts');
  const realLinks = routes.links;
  const pointsMod = await import('#lib/server/analysis/discussion-points.ts');
  const realPoints = routes.points;
  const pointCalls: { input: string; tracks: string[][]; messages: number; last: string; extra: unknown }[] = [];
  let pointAnswer: (() => string) | null = null;
  routes.points = async (messages, opts) => {
    pointCalls.push({
      input: String(textOf(messages[1])),
      tracks: pointsAsk(messages as never),
      messages: messages.length,
      last: String(messages.at(-1)!.content),
      extra: opts.extra,
    });
    if (!pointAnswer) throw new ModelCallError('模型沒有回傳內容：finish_reason=length');
    return { content: pointAnswer(), usage: { cost: 0.01 } } as never;
  };
  const id = await readyRun();
  process.env.OPENROUTER_API_KEY = 'test';
  process.env.EXCHANGE_CONCURRENCY = '3';
  const firstAsks = (_u: unknown, k: number, turn: { units: { from: number }[] }) =>
    turn.units.length === 1 ? { asks: true } : k === 0 ? { setup: turn.units[1].from } : k === 1 ? { asks: true } : {};
  try {
    let active = 0;
    let firstAlone = true;
    let n = 0;
    const good = fakeExchangeChat(firstAsks, 0.002);
    routes.links = async (messages, opts) => {
      const k = n++;
      if (k === 0 && active) firstAlone = false;
      if (k > 0 && active && n === 2) firstAlone = false;
      active++;
      try {
        await new Promise((r) => setTimeout(r, k === 0 ? 40 : 5));
        if (k === 4) throw new ModelCallError('OpenRouter 回傳 500（流量限制或暫時故障）');
        return await good.fn(messages, opts);
      } finally {
        active--;
      }
    };
    await startAnalysis(id);
    const failed = await waitFor(id, status('failed'), 'exchange failure');
    assert.match(failed.run.stages.analysis.error ?? '', /OpenRouter 回傳 500/);
    assert.ok(firstAlone, 'the first turn is sent before the others');
    assert.equal(good.calls[0].opts.temperature, null);
    assert.deepEqual(good.calls[0].opts.extra, { max_tokens: 12000, usage: { include: true } });
    const saved = new Map<string, unknown>(failed.analysis.links);
    const built = buildItems({ transcript, speakers, groups: failed.analysis.groups });
    const turns = links.exchangeIndex(built.sents, built.cues.length).turns;
    assert.ok(
      turns.some((t) => !/^c\d+$/.test(t.speaker)),
      'the turns of the moderator are sent too',
    );
    const doneTurns = turns.filter((t) => t.units.every((u) => saved.has(u.id)));
    assert.ok(
      doneTurns.length >= 1 && doneTurns.length < turns.length,
      `${doneTurns.length} of ${turns.length} turns saved`,
    );

    const again = fakeExchangeChat(firstAsks, 0.002);
    routes.links = again.fn;
    await startAnalysis(id, { mode: 'continue' });
    const noPoints = await waitFor(id, status('failed'), 'point failure');
    assert.match(noPoints.run.stages.analysis.error ?? '', /finish_reason=length/);
    assert.equal(pointCalls.length, 1);
    assert.match(pointCalls[0].input, /^這場辯論的線：\n\n# 線\ns\d+ [^\n｜]+｜/);
    assert.deepEqual(pointCalls[0].extra, pointsMod.ISSUE_REQUEST.extra);
    assert.equal('points' in noPoints.analysis, false);
    const kept = built.sents.filter((u) => u.speaker !== 'trimmed');
    assert.equal(new Map(noPoints.analysis.links).size, kept.length);
    assert.equal(again.calls.length, turns.length - doneTurns.length);
    assert.deepEqual(
      new Set(again.calls.map((c) => c.units[0].from)),
      new Set(turns.filter((t) => !doneTurns.includes(t)).map((t) => t.units[0].from)),
    );
    const tracks = exchangeView(
      built.sents,
      new Map<string, import('#lib/definition/type/unit.ts').UnitLink>(noPoints.analysis.links),
    ).tracks();
    assert.equal(tracks.length, turns.length);
    const asked = tracks.filter((t) => t.length > 1);
    assert.ok(
      asked.length > 1 && asked.length < tracks.length,
      `${asked.length} of ${tracks.length} tracks have two or more units`,
    );
    assert.deepEqual(pointCalls[0].tracks, tracks);
    pointAnswer = () => JSON.stringify({ points: [{ title: '第一件事', units: asked[0] }] });
    await startAnalysis(id, { mode: 'continue' });
    const g = await waitFor(id, status('done'), 'done after continue');
    assert.equal(pointCalls.length, 3); // 檢查沒過（有單位不在任何討論點裡）：重問一次
    assert.deepEqual(
      pointCalls.map((c) => c.messages),
      [2, 2, 4],
    );
    const leftOut = tracks.flat().filter((u) => !asked[0].includes(u));
    assert.equal(
      pointCalls[2].last,
      `這個回答有問題，請修正後重新輸出完整的 JSON：\n這些單位不在任何討論點裡：${leftOut.join('、')}`,
    );
    assert.deepEqual(
      g.analysis.points!.map((p: { units: string[] }) => p.units),
      tracks,
    );
    const titled = g.analysis.points!.find((p: { units: string[] }) => p.units[0] === asked[0][0]);
    assert.deepEqual(titled, { id: `p${tracks.indexOf(asked[0]) + 1}`, title: '第一件事', units: asked[0] });
    const textOf = new Map(built.sents.map((u) => [u.id, u.text]));
    assert.ok(
      g.analysis.points!.every(
        (p: { title: string; units: string[] }) =>
          p === titled || textOf.get(p.units[0])!.startsWith(p.title.replace(/…$/, '')),
      ),
    );
    assert.equal(again.calls.length, turns.length - doneTurns.length);
    for (const gone of ['judgments', 'reactions']) assert.equal(gone in g.analysis, false, gone);
    assert.equal(g.analysis.meta.exchangeModel, 'anthropic/claude-haiku-5.5');
    assert.ok(
      Math.abs(g.analysis.meta.modelCost - 0.002 * (good.calls.length + again.calls.length) - 0.02) < 1e-9,
      `cost ${g.analysis.meta.modelCost}`,
    ); // 找交鋒的請求加上整理討論點的兩個請求（失敗的那一個沒有花費）
    for (const gone of ['roles', 'replies', 'hostActs']) assert.equal(gone in g.analysis, false);
  } finally {
    routes.links = realLinks;
    routes.points = realPoints;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.EXCHANGE_CONCURRENCY;
  }
});

test('without the Jev key: a video analysis does not start, redoing only the exchange needs no key, and the sample gets mock labels', async () => {
  const id = await readyRun(transcript, 'youtube');
  const labelled = await readyRun(transcript, 'youtube');
  await startAnalysis(labelled);
  assert.equal((await waitFor(labelled, status('done'), 'done')).analysis.meta.mode, 'jev');
  const sampleId = await readyRun();
  delete process.env.TYPESAFE_API_KEY;
  try {
    await assert.rejects(startAnalysis(id), /TYPESAFE_API_KEY/);
    assert.equal(full(await runs.getRun(id)).run.stages.analysis.status, 'pending');
    await startAnalysis(labelled, { mode: 'exchanges' });
    await waitFor(labelled, status('done'), 'done again');
    await startAnalysis(sampleId);
    const g = await waitFor(sampleId, status('done'), 'sample done');
    assert.equal(g.analysis.meta.mode, 'mock');
    assert.ok(g.analysis.labels.length > 0);
  } finally {
    process.env.TYPESAFE_API_KEY = 'test';
  }
});

test('continue is refused when the saved labels and the rest would come from different classifiers', async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(
    id,
    (g) => g.run.stages.analysis.progress?.phase === 'classify' && g.run.stages.analysis.progress!.done! > 0,
    'first batch',
  );
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.meta.mode, 'jev');
  delete process.env.TYPESAFE_API_KEY;
  try {
    await assert.rejects(startAnalysis(id, { mode: 'continue' }), /請重新分析/);
  } finally {
    process.env.TYPESAFE_API_KEY = 'test';
  }
  await startAnalysis(id, { mode: 'continue' });
  assert.equal((await waitFor(id, status('done'), 'done')).analysis.meta.mode, 'jev');
});
