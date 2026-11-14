// 只重做回應（mode 'replies'）和只改段落種類：分類留著、一句都不再送 Jev 分類；可以取消再接續；
// 段落改了之後接續，回應連結用新的段落重做；只改種類的講者存檔不讓後面的步驟作廢，改換人點照舊作廢。
// 用假的 Jev（數分類的請求有幾個），回應連結沒有 OpenRouter 金鑰，用結構的假連結
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, test } from 'vitest';
import { splitUnits } from './helpers/units.ts';

// 假的 Jev：分類的請求有 `function` 這一題；主持人和媒體的作用是 `speech_act` 加上 procedural 這個選項
const count = { classify: 0, host: 0, answer: 0 };
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const b = JSON.parse(body) as { state: { sentence?: string }; questions: Record<string, { criteria?: Record<string, string> }> };
    if (b.questions.function) count.classify++;
    else if (b.questions.speech_act?.criteria?.procedural) count.host++;
    else if (b.questions.answered) count.answer++;
    const asks = /[？?]/.test(b.state.sentence ?? '');
    const answers = Object.fromEntries(
      Object.entries(b.questions).map(([k, q]) => {
        const keys = Object.keys(q.criteria ?? {});
        // 有問號的是提問；其他的選第一個（主持人的作用選第二個：程序）
        const choice = keys.includes('question') ? (asks ? 'question' : keys[1]) : k === 'function' && asks ? 'attack' : keys[0];
        return [k, { choice, confidence: 0.9, probabilities: { [choice]: 0.9 } }];
      })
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

const runs = await import('../src/lib/server/runs.ts');
type FullRun = import('../src/lib/server/runs.ts').FullRun;
const { startAnalysis, cancelAnalysis, isAnalyzing } = await import('../src/lib/server/analysis.ts');
const { sectionsFromTurns } = await import('../src/lib/shared/exchanges.ts');
const { PUT } = await import('../src/routes/api/runs/[id]/speakers/+server.ts');

const fixture = JSON.parse(readFileSync(new URL('./fixtures/taipei-debate-2026.json', import.meta.url), 'utf8')) as { turns: { speaker: string; text: string; section: 'statement' | 'cross' | 'question' }[] };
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
  for (const piece of t.text.replace(/\n/g, '').split(/(?<=[，。？！])/).filter((x) => x.trim())) cues.push({ start: cues.length * 2, end: cues.length * 2 + 2, text: piece });
  turnRanges.push({ from, to: cues.length - 1 });
  if (marks.at(-1)?.speaker !== sid(t.speaker)) marks.push({ cue: from, speaker: sid(t.speaker) });
}
const sections = sectionsFromTurns(turnRanges, fixture.turns.map((t) => t.section));
// 交叉詰問都改成申論：輪次和連結的種類會變
const noCross = sectionsFromTurns(turnRanges, fixture.turns.map((t) => (t.section === 'cross' ? 'statement' : t.section)));

const putSpeakers = async (id: string, body: unknown) => {
  const res = (await PUT({ params: { id }, request: new Request('http://x/', { method: 'PUT', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) } as never)) as Response;
  assert.equal(res.status, 200, await res.clone().text());
  return res.json();
};
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 1200; i++) {
    const g = await runs.getRun(id);
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const status = (s: string) => (g: FullRun) => g.run.stages.analysis.status === s && !isAnalyzing(g.run.id);
const phase = (p: string) => (g: FullRun) => g.run.stages.analysis.progress?.phase === p;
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
  const g = await runs.getRun(id);
  const unit = (g.analysis.labels as [string, unknown][])[3][0];
  await runs.updateStageFile(id, 'analysis', (cur) => ({ ...cur, overrides: [[unit, 'defense']], edits: { [unit]: { topic: 'character' } } }));
  return { id, unit, before: await runs.getRun(id) };
}

test("mode 'replies' keeps the labels and the corrections, sends no classification request, redoes the reply passes and keeps the summary", { timeout: 60000 }, async () => {
  const { id, unit, before } = await analysedRun();
  assert.ok(count.classify > 0);
  const c0 = { ...count };
  // 使用者也改過討論點和標題：討論點重做之後編號不一樣，這些修正要拿掉
  assert.ok((before.analysis.points as unknown[]).length > 0, 'the first analysis has points');
  await runs.updateStageFile(id, 'analysis', (cur) => ({ ...cur, edits: { ...cur.edits, [unit]: { ...cur.edits[unit], points: ['p1'] }, s1: { points: [] }, p1: { title: '我改的標題' } } }));
  await startAnalysis(id, { mode: 'replies' });
  const g = await waitFor(id, status('done'), 'replies done');
  assert.deepEqual(g.analysis.points, before.analysis.points, 'the points are made again (the same ones in mock mode)');
  assert.equal(count.classify - c0.classify, 0, 'no classification request');
  const hostUnits = (before.analysis.hostActs as unknown[]).length;
  assert.equal(count.host - c0.host, hostUnits, 'every host unit asked again');
  assert.ok(count.answer > c0.answer, 'answers judged again');
  const a = g.analysis;
  assert.equal(a.complete, true);
  assert.deepEqual(a.labels, before.analysis.labels);
  assert.deepEqual(a.overrides, [[unit, 'defense']]);
  assert.deepEqual(a.edits, { [unit]: { topic: 'character' } });
  assert.equal(a.fingerprint, before.analysis.fingerprint);
  assert.deepEqual(a.groups, before.analysis.groups);
  assert.equal((a.replies as unknown[]).length, (before.analysis.replies as unknown[]).length);
  assert.equal((a.hostActs as unknown[]).length, hostUnits);
  assert.deepEqual(a.sections, sections);
  assert.equal(a.meta.model, 'jev-fake'); // 分類的模型照舊
  assert.ok(a.meta.tokens > before.analysis.meta.tokens);
  // 政見摘要只看類別：留著
  assert.equal(g.run.stages.summary.status, 'done');
  assert.deepEqual(g.summary, summaryFile);
  assert.equal(g.run.stages.units.status, 'done');
});

test("mode 'replies' is refused while a job runs, and can be cancelled and continued without classifying again", { timeout: 60000 }, async () => {
  const { id, before } = await analysedRun();
  const c0 = { ...count };
  await startAnalysis(id, { mode: 'replies' });
  // 開始時舊的回應結果就拿掉了，分類還在
  const started = await runs.getRun(id);
  assert.equal(started.analysis.complete, false);
  assert.deepEqual(started.analysis.replies, []);
  assert.equal(started.analysis.points, undefined, 'the old points are removed too');
  assert.deepEqual(started.analysis.labels, before.analysis.labels);
  await assert.rejects(startAnalysis(id, { mode: 'replies' }), (e: { status: number }) => e.status === 409);
  await assert.rejects(startAnalysis(id, { mode: 'restart' }), (e: { status: number }) => e.status === 409);
  await waitFor(id, phase('answer'), 'answer phase');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.match(mid.run.stages.analysis.error ?? '', /已取消/);
  assert.equal(mid.analysis.complete, false);
  assert.deepEqual(mid.analysis.labels, before.analysis.labels);
  const linksBefore = mid.analysis.replies;
  assert.ok(linksBefore.length > 0);
  const pointsBefore = mid.analysis.points;
  assert.ok(pointsBefore.length > 0, 'the points were saved before the answer pass');
  assert.equal(mid.run.stages.summary.status, 'done'); // 取消也不動摘要

  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'continued');
  assert.equal(count.classify - c0.classify, 0);
  assert.deepEqual(g.analysis.replies, linksBefore); // 做好的連結沒有重做
  assert.deepEqual(g.analysis.points, pointsBefore);
  assert.ok((g.analysis.judgments as unknown[]).length > 0);
  assert.equal(g.run.stages.summary.status, 'done');
});

test("mode 'replies' is refused when a unit has no label or there is no analysis; an unknown mode is a 400", { timeout: 60000 }, async () => {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.completeStage(id, 'transcript', { cues });
  await putSpeakers(id, { candidates, marks, sections });
  await splitUnits(id);
  await assert.rejects(startAnalysis(id, { mode: 'replies' }), (e: { status: number }) => e.status === 409);
  await assert.rejects(startAnalysis(id, { mode: 'nope' }), (e: { status: number }) => e.status === 400);
  await startAnalysis(id);
  await waitFor(id, (g) => (g.analysis?.labels?.length ?? 0) > 0, 'some labels');
  cancelAnalysis(id);
  await waitFor(id, status('failed'), 'cancelled');
  await assert.rejects(startAnalysis(id, { mode: 'replies' }), (e: { status: number; message: string }) => e.status === 409 && /沒有分類/.test(e.message));
});

test('a restart resets the summary when it starts', { timeout: 60000 }, async () => {
  const { id } = await analysedRun();
  await startAnalysis(id, { mode: 'restart' });
  const g = await runs.getRun(id);
  assert.equal(g.run.stages.summary.status, 'pending');
  assert.equal(g.summary, null);
  await waitFor(id, status('done'), 'restart done');
});

test('a kind-only speaker save keeps the units, the labels and the summary; continue after it makes the links again with the new sections; a turn-point change still resets', { timeout: 60000 }, async () => {
  const { id, before } = await analysedRun();
  // 只改段落種類：步驟都不動
  await putSpeakers(id, { candidates, marks, sections: noCross });
  let g = await runs.getRun(id);
  assert.deepEqual(g.speakers.sections, noCross);
  for (const s of ['speakers', 'units', 'analysis', 'summary']) assert.equal(g.run.stages[s as 'units'].status, 'done', s);
  assert.deepEqual(g.analysis.labels, before.analysis.labels);
  assert.deepEqual(g.analysis.sections, sections); // 分析存著它用的段落：網頁比對後標成過時
  assert.deepEqual(g.summary, summaryFile);

  // 用舊的段落開始只重做回應，取消；改回交叉詰問以外的段落再接續：連結用新的段落重做
  await putSpeakers(id, { candidates, marks, sections });
  await startAnalysis(id, { mode: 'replies' });
  await waitFor(id, phase('answer'), 'answer phase');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.deepEqual(mid.analysis.sections, sections);
  await putSpeakers(id, { candidates, marks, sections: noCross });
  const c0 = { ...count };
  await startAnalysis(id, { mode: 'continue' });
  g = await waitFor(id, status('done'), 'continued');
  assert.equal(count.classify - c0.classify, 0);
  assert.equal(count.host - c0.host, 0, 'host acts kept');
  assert.deepEqual(g.analysis.sections, noCross);
  assert.notDeepEqual(g.analysis.replies, mid.analysis.replies, 'links made again with the new sections');
  assert.ok(Array.isArray(g.analysis.points), 'points made again with the new links');

  // 改換人點：分析作廢（和以前一樣）
  await putSpeakers(id, { candidates, marks: [...marks.slice(0, 2), { cue: marks[2].cue + 1, speaker: marks[2].speaker }, ...marks.slice(3)], sections: noCross });
  g = await runs.getRun(id);
  assert.equal(g.run.stages.analysis.status, 'pending');
  assert.equal(g.analysis, null);
  assert.equal(g.run.stages.summary.status, 'pending');
});
