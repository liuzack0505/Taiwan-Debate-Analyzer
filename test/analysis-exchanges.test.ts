// 回應的階段（模擬模式）：用 2026 台北市長辯論的交叉詰問和媒體提問跑一次完整的分析，
// 看連線、討論線和回答的判斷都存了，取消後接續不重做，判斷都有依據，連線和討論線不能改
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { splitUnits } from './helpers/units.ts';

process.env.MOCK = '1';
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-exchanges-')), 'data');
process.env.ANALYSIS_BATCH = '10';
process.env.ANALYSIS_BATCH_DELAY_MS = '30';

const runs = await import('../src/lib/server/runs.ts');
type FullRun = import('../src/lib/server/runs.ts').FullRun;
const { buildItems, startAnalysis, cancelAnalysis } = await import('../src/lib/server/analysis.ts');
const { exchangeView, sectionsFromTurns } = await import('../src/lib/shared/exchanges.ts');

const fixture = JSON.parse(readFileSync(new URL('./fixtures/taipei-debate-2026.json', import.meta.url), 'utf8')) as { turns: { row: number; speaker: string; text: string; act: string | null; section: 'statement' | 'cross' | 'question'; expectedParentRow: number | null }[] };
const candidates = [
  { id: 'c1', number: 1, name: '沈伯洋' },
  { id: 'c2', number: 2, name: '蔣萬安' },
];
const sid = (s: string) => (s === '沈伯洋' ? 'c1' : s === '蔣萬安' ? 'c2' : 'mod');
// 每一輪切成像雲端辨識的 cue（每個標點後面切）
const cues: { start: number; end: number; text: string }[] = [];
const speakerOf: string[] = [];
const rowOf: number[] = [];
const turnRanges: { from: number; to: number }[] = [];
for (const t of fixture.turns) {
  turnRanges.push({ from: cues.length, to: cues.length });
  for (const piece of t.text.replace(/\n/g, '').split(/(?<=[，。？！])/).filter((x) => x.trim())) {
    cues.push({ start: cues.length * 2, end: cues.length * 2 + 2, text: piece });
    speakerOf.push(sid(t.speaker));
    rowOf.push(t.row);
  }
  turnRanges.at(-1)!.to = cues.length - 1;
}
// 段落：使用者會一輪一輪分類；這裡用文字紀錄的段落當成使用者的選擇
const sectionsOfFixture = sectionsFromTurns(turnRanges, fixture.turns.map((t) => t.section));
const transcript = { cues };
const speakers = { candidates, speakers: speakerOf, corrections: [], segments: [], sections: sectionsOfFixture };

async function readyRun() {
  const { id } = await runs.createRun({ source: { kind: 'paste' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  await splitUnits(id); // 分析要先切好單位
  return id;
}
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 1200; i++) {
    const g = await runs.getRun(id);
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const status = (s: string) => (g: FullRun) => g.run.stages.analysis.status === s;

test('a media question and the cross-examination: links, points and judgments are saved; a resumed job does not redo them', { timeout: 60000 }, async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.run.stages.analysis.progress?.phase === 'answer', 'answer phase');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.complete, false);
  const linksBefore = new Map<string, unknown>(mid.analysis.links);
  assert.ok(linksBefore.size > 0);

  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done');
  const a = g.analysis;
  assert.equal(a.units, 4);
  const built = buildItems({ transcript, speakers, groups: a.groups });
  const units = built.sents;
  const links = new Map<string, import('../src/lib/shared/types.ts').UnitLink>(a.links);
  // 每個單位（每一位說話者，主持人也算）都有一筆連線；接續沒有改掉之前的答案
  assert.equal(links.size, units.filter((u) => u.speaker !== 'trimmed').length);
  for (const [k, v] of linksBefore) assert.deepEqual(links.get(k), v);
  // 舊的結構都不存了：只有連線
  for (const gone of ['hostActs', 'replies', 'followUps', 'sections', 'roles']) assert.equal(gone in a, false, gone);
  // 媒體提問：接著回答的候選人有一個判斷（模擬的連線只看輪次：下一位開口的候選人回應前面最近的問題）
  const view = exchangeView(units, links);
  const tvbs = units.find((u) => u.speaker === 'mod' && u.text.includes('會不會更方便'))!;
  assert.equal(view.isQuestion(tvbs.id), true);
  const keys = (a.judgments as [string, unknown][]).map(([k]) => k);
  assert.ok(keys.includes(`${tvbs.id}:c2`), '媒體的問題，接著回答的候選人有判斷');
  for (const [, j] of a.judgments as [string, { answered: string; nonReply: string | null }][]) {
    assert.ok(['reply', 'implicit', 'none'].includes(j.answered));
    assert.equal(j.nonReply === null, j.answered !== 'none'); // 只有沒有回答才有方式
  }
  // 每個判斷都有依據：剛好是「有候選人回應的問題」那幾個，沒有回應的問題沒有判斷
  assert.deepEqual([...keys].sort(), view.evidence().map((e) => `${e.question}:${e.candidate}`).sort());
  assert.ok(view.evidence().every((e) => e.units.length > 0));
  assert.deepEqual(a.reactions, []); // 模擬的連線沒有反應

  // 討論線：連線連在一起的單位，編號 p1、p2…；一個單位只在一條線裡。模擬模式的標題是第一個單位開頭的字
  const byId = new Map(units.map((u) => [u.id, u]));
  const points = a.points as { id: string; title: string; units: string[] }[];
  assert.ok(points.length > 0);
  assert.deepEqual(points.map((p) => p.id), points.map((_, i) => `p${i + 1}`));
  assert.deepEqual(points.map((p) => p.units), view.tracks());
  assert.ok(points.some((p) => p.units.length > 1));
  assert.equal(new Set(points.flatMap((p) => p.units)).size, points.flatMap((p) => p.units).length);
  assert.ok(points.every((p) => p.title && byId.get(p.units[0])!.text.startsWith(p.title.replace(/…$/, ''))));

  // 修正：只收回答的判斷和單位的細項；連線和討論線（上層、討論線、標題）不能改，存好的修正不動
  const { PUT } = await import('../src/routes/api/runs/[id]/overrides/+server.ts');
  const put = (edits: unknown) => PUT({ params: { id }, request: new Request('http://x/', { method: 'PUT', body: JSON.stringify({ edits }), headers: { 'content-type': 'application/json' } }) } as never) as Promise<Response>;
  const answer = units.find((x) => x.speaker === 'c2' && x.idx > tvbs.idx)!;
  assert.equal((await put({ [`${tvbs.id}:c2`]: { answered: 'implicit' } })).status, 200);
  for (const bad of [{ [answer.id]: { repliesTo: tvbs.id } }, { [answer.id]: { repliesTo: 'none' } }, { [answer.id]: { points: ['p1'] } }, { p1: { title: '新的標題' } }, { [answer.id]: { speechAct: 'question' } }, { [answer.id]: { followUp: 'challenges' } }])
    assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
  const after = (await runs.getRun(id)).analysis;
  assert.deepEqual(after.edits, { [`${tvbs.id}:c2`]: { answered: 'implicit' } });
  assert.deepEqual(after.points, points, 'the points are not changed');
});
