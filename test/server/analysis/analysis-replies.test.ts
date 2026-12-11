// 只重做交鋒（mode 'exchanges'）和只改段落種類：分類留著、一個請求都不再送 Jev；
// 只改種類的講者存檔不讓後面的步驟作廢，改換人點照舊作廢。
// 用假的 Jev（數分類的請求有幾個），回應連結沒有 OpenRouter 金鑰，用結構的假連結
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, test } from 'vitest';
import { splitUnits } from '../../helpers/units.ts';
import { full } from '../../helpers/saved-run.ts';

// 假的 Jev：分類的請求有 `function` 這一題；主持人和媒體的作用是 `speech_act` 加上 procedural 這個選項
const count = { classify: 0, other: 0 };
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const b = JSON.parse(body) as {
      state: { sentence?: string };
      questions: Record<string, { criteria?: Record<string, string> }>;
    };
    if (b.questions.function) count.classify++;
    else count.other++;
    const asks = /[？?]/.test(b.state.sentence ?? '');
    const answers = Object.fromEntries(
      Object.entries(b.questions).map(([k, q]) => {
        const keys = Object.keys(q.criteria ?? {});
        // 有問號的是提問；其他的選第一個（主持人的作用選第二個：程序）
        const choice = keys.includes('question')
          ? asks
            ? 'question'
            : keys[1]
          : k === 'function' && asks
            ? 'attack'
            : keys[0];
        return [k, { choice, confidence: 0.9, probabilities: { [choice]: 0.9 } }];
      }),
    );
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ model: 'jev-fake', usage: { input_tokens: 5 }, answers }));
  });
});
await new Promise<void>((r) => fake.listen(0, r));
afterAll(() => fake.close());

delete process.env.MOCK;
delete process.env.OPENROUTER_API_KEY;
process.env.TYPESAFE_API_KEY = 'test';
process.env.JEV_ENDPOINT = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/systemone`;
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-replies-')), 'data');
process.env.ANALYSIS_BATCH = '10';
process.env.ANALYSIS_BATCH_DELAY_MS = '30';

const runs = await import('#lib/server/runs.ts');
type FullRun = import('../../helpers/saved-run.ts').FullRun;
const { startAnalysis } = await import('#lib/server/analysis/analysis-job.ts');
const { cancelJob, runningJob } = await import('#lib/server/stage-jobs.ts');
const cancelAnalysis = (id: string) => cancelJob(id, 'analysis');
const isAnalyzing = (id: string) => runningJob(id) === 'analysis';
const { sectionsFromTurns } = await import('#lib/rule/exchanges.ts');
const { PUT } = await import('../../../src/routes/api/runs/[id]/speakers/+server.ts');

const fixture = JSON.parse(
  readFileSync(new URL('../../fixtures/taipei-debate-2026.json', import.meta.url), 'utf8'),
) as { turns: { speaker: string; text: string; section: 'statement' | 'cross' | 'question' }[] };
const candidates = [
  { id: 'c1', number: 1, name: '沈伯洋' },
  { id: 'c2', number: 2, name: '蔣萬安' },
];
const sid = (s: string) => (s === '沈伯洋' ? 'c1' : s === '蔣萬安' ? 'c2' : 'mod');
const cues: { start: number; end: number; text: string }[] = [];
const turnRanges: { from: number; to: number }[] = [];
const marks: { cue: number; speaker: string }[] = [];
for (const t of fixture.turns) {
  const from = cues.length;
  for (const piece of t.text
    .replace(/\n/g, '')
    .split(/(?<=[，。？！])/)
    .filter((x) => x.trim()))
    cues.push({ start: cues.length * 2, end: cues.length * 2 + 2, text: piece });
  turnRanges.push({ from, to: cues.length - 1 });
  if (marks.at(-1)?.speaker !== sid(t.speaker)) marks.push({ cue: from, speaker: sid(t.speaker) });
}
const sections = sectionsFromTurns(
  turnRanges,
  fixture.turns.map((t) => t.section),
);
// 交叉詰問都改成申論：輪次和連結的種類會變
const noCross = sectionsFromTurns(
  turnRanges,
  fixture.turns.map((t) => (t.section === 'cross' ? 'statement' : t.section)),
);

const putSpeakers = async (id: string, body: unknown) => {
  const res = (await PUT({
    params: { id },
    request: new Request('http://x/', {
      method: 'PUT',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    }),
  } as never)) as Response;
  assert.equal(res.status, 200, await res.clone().text());
  return res.json();
};
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 1200; i++) {
    const g = full(await runs.getRun(id));
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const status = (s: string) => (g: FullRun) => g.run.stages.analysis.status === s && !isAnalyzing(g.run.id);
const summaryFile = { model: 'fake', at: 'x', candidates: [] };

// 一筆分析做完、有政見摘要、使用者改過一句的類別和細節
async function analysedRun() {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.completeStage(id, 'transcript', { cues });
  await putSpeakers(id, { candidates, marks, sections });
  await splitUnits(id);
  await startAnalysis(id);
  await waitFor(id, status('done'), 'first analysis');
  await runs.completeStage(id, 'summary', summaryFile);
  const g = full(await runs.getRun(id));
  const unit = (g.analysis.labels as [string, unknown][])[3][0];
  await runs.updateStageFile(id, 'analysis', (cur) =>
    cur ? { ...cur, overrides: [[unit, 'defense']], edits: { [unit]: { topic: 'character' } } } : undefined,
  );
  return { id, unit, before: full(await runs.getRun(id)) };
}

test("mode 'exchanges' keeps the labels and the corrections, sends no classification request, redoes the reply passes and keeps the summary", {
  timeout: 60000,
}, async () => {
  const { id, unit, before } = await analysedRun();
  assert.ok(count.classify > 0);
  const c0 = { ...count };
  assert.ok((before.analysis.points as unknown[]).length > 0, 'the first analysis has points');
  await startAnalysis(id, { mode: 'exchanges' });
  const g = await waitFor(id, status('done'), 'replies done');
  assert.deepEqual(g.analysis.points, before.analysis.points, 'the points are made again (the same ones in mock mode)');
  assert.equal(count.classify - c0.classify, 0, 'no classification request');
  assert.equal(count.other, 0, 'Jev gets no request for the reply passes');
  const a = g.analysis;
  assert.equal(a.complete, true);
  assert.deepEqual(a.labels, before.analysis.labels);
  assert.deepEqual(a.overrides, [[unit, 'defense']]);
  assert.deepEqual(a.edits, { [unit]: { topic: 'character' } });
  assert.equal(a.fingerprint, before.analysis.fingerprint);
  assert.deepEqual(a.groups, before.analysis.groups);
  assert.deepEqual(a.links, before.analysis.links); // 連線重做了（模擬的連線只看輪次，所以一樣）
  assert.ok((a.links as unknown[]).length > 0);
  assert.equal('sections' in a, false); // 分析不存段落
  assert.equal(a.meta.model, 'jev-fake'); // 分類的模型照舊
  assert.equal(a.meta.tokens, before.analysis.meta.tokens);
  for (const gone of ['judgments', 'reactions']) assert.equal(gone in a, false, gone);
  // 政見摘要只看類別：留著
  assert.equal(g.run.stages.summary.status, 'done');
  assert.deepEqual(g.summary, summaryFile);
  assert.equal(g.run.stages.units.status, 'done');
});

test("mode 'exchanges' is refused when a unit has no label or there is no analysis; an unknown mode is a 400", {
  timeout: 60000,
}, async () => {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.completeStage(id, 'transcript', { cues });
  await putSpeakers(id, { candidates, marks, sections });
  await splitUnits(id);
  await assert.rejects(startAnalysis(id, { mode: 'exchanges' }), (e: { status: number }) => e.status === 409);
  await assert.rejects(startAnalysis(id, { mode: 'nope' }), (e: { status: number }) => e.status === 400);
  await startAnalysis(id);
  await waitFor(id, (g) => (g.analysis?.labels?.length ?? 0) > 0, 'some labels');
  cancelAnalysis(id);
  await waitFor(id, status('failed'), 'cancelled');
  await assert.rejects(
    startAnalysis(id, { mode: 'exchanges' }),
    (e: { status: number; message: string }) => e.status === 409 && /沒有分類/.test(e.message),
  );
});

test('a restart resets the summary when it starts', { timeout: 60000 }, async () => {
  const { id } = await analysedRun();
  await startAnalysis(id, { mode: 'restart' });
  const g = full(await runs.getRun(id));
  assert.equal(g.run.stages.summary.status, 'pending');
  assert.equal(g.summary, null);
  await waitFor(id, status('done'), 'restart done');
});

test('a kind-only speaker save keeps the units, the labels, the reply results and the summary; the reply passes give the same links after it; a turn-point change still resets', {
  timeout: 60000,
}, async () => {
  const { id, before } = await analysedRun();
  // 只改段落種類：步驟都不動，回應的結果也不動（交鋒不看段落）
  await putSpeakers(id, { candidates, marks, sections: noCross });
  let g = full(await runs.getRun(id));
  assert.deepEqual(g.speakers.sections, noCross);
  for (const s of ['speakers', 'units', 'analysis', 'summary'])
    assert.equal(g.run.stages[s as 'units'].status, 'done', s);
  assert.deepEqual(g.analysis.labels, before.analysis.labels);
  assert.deepEqual(g.analysis.links, before.analysis.links);
  assert.deepEqual(g.summary, summaryFile);

  // 段落種類改了之後只重做回應：不送 Jev，連線和討論點和原來一樣（交鋒不看段落）
  const c0 = { ...count };
  await startAnalysis(id, { mode: 'exchanges' });
  g = await waitFor(id, status('done'), 'replies done');
  assert.equal(count.classify - c0.classify, 0);
  assert.deepEqual(g.analysis.links, before.analysis.links);
  assert.deepEqual(g.analysis.points, before.analysis.points);

  // 改換人點：分析作廢（和以前一樣）
  await putSpeakers(id, {
    candidates,
    marks: [...marks.slice(0, 2), { cue: marks[2].cue + 1, speaker: marks[2].speaker }, ...marks.slice(3)],
    sections: noCross,
  });
  g = full(await runs.getRun(id));
  assert.equal(g.run.stages.analysis.status, 'pending');
  assert.equal(g.analysis, null);
  assert.equal(g.run.stages.summary.status, 'pending');
});
