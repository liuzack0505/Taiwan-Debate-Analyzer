// 第三到第五階段（模擬模式）：用 2026 台北市長辯論的交叉詰問和媒體提問跑一次完整的分析，
// 看回應、回答的判斷和追問都存了，取消後接續不重做，也記下回應和文字紀錄裡「這一輪在回應哪一輪」對得上多少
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
const { sectionsFromTurns } = await import('../src/lib/shared/exchanges.ts');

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

test('a media question to both candidates and the cross-examination: replies, judgments and follow-ups are saved; a resumed job does not redo them', { timeout: 60000 }, async () => {
  const id = await readyRun();
  await startAnalysis(id);
  await waitFor(id, (g) => g.run.stages.analysis.progress?.phase === 'answer', 'answer phase');
  cancelAnalysis(id);
  const mid = await waitFor(id, status('failed'), 'cancelled');
  assert.equal(mid.analysis.complete, false);
  const repliesBefore = new Map<string, string | null>(mid.analysis.replies);
  assert.ok(repliesBefore.size > 0);

  await startAnalysis(id, { mode: 'continue' });
  const g = await waitFor(id, status('done'), 'done');
  const a = g.analysis;
  assert.equal(a.units, 4);
  const built = buildItems({ transcript, speakers, groups: a.groups });
  const units = built.sents;
  const replies = new Map<string, string | null>(a.replies);
  // 每個候選人的單位都問過一次（沒有選項的記成沒有上層）；接續沒有改掉之前的答案
  assert.equal(replies.size, units.filter((u) => u.speaker.startsWith('c')).length);
  for (const [k, v] of repliesBefore) assert.equal(replies.get(k), v);
  // 媒體提問：兩位候選人各有一個判斷
  const tvbs = units.find((u) => u.speaker === 'mod' && u.text.includes('會不會更方便'))!;
  const keys = new Set((a.judgments as [string, unknown][]).map(([k]) => k));
  assert.ok(keys.has(`${tvbs.id}:c1`) && keys.has(`${tvbs.id}:c2`), '媒體的問題兩位都有判斷');
  for (const [, j] of a.judgments as [string, { answered: string; nonReply: string | null }][]) {
    assert.ok(['reply', 'implicit', 'none'].includes(j.answered));
    assert.equal(j.nonReply === null, j.answered !== 'none'); // 只有沒有回答才有方式
  }
  // 交叉詰問裡有追問
  assert.ok((a.followUps as unknown[]).length > 0);
  // 主持人和媒體的每個單位都有作用；媒體的問題是提問
  const hostActs = new Map<string, { act: string }>(a.hostActs);
  assert.equal(hostActs.size, units.filter((x) => !x.speaker.startsWith('c')).length);
  assert.equal(hostActs.get(tvbs.id)?.act, 'question');
  assert.equal('links' in a, false);
  // 模擬的回應連結只看結構：問題 ← 回答 ← 追問，最多兩層（以前的字詞重疊會一個接一個串成很深的鏈）
  const depth = (x: string): number => (replies.get(x) ? 1 + depth(replies.get(x)!) : 0);
  const deepest = Math.max(...units.map((x) => depth(x.id)));
  assert.ok(deepest >= 1 && deepest <= 2, `deepest ${deepest}`);

  // 和文字紀錄比：候選人回應的單位，落在「期待的上一輪」裡的比例（模擬模式只是字詞重疊，記下來當基準，不當成品質）
  const rowOfUnit = (u: { cue: number }) => rowOf[u.cue];
  const byId = new Map(units.map((u) => [u.id, u]));
  const expected = new Map(fixture.turns.map((t) => [t.row, t.expectedParentRow]));
  let linked = 0;
  let right = 0;
  for (const u of units) {
    const p = replies.get(u.id);
    const want = expected.get(rowOfUnit(u));
    if (!p || !want) continue;
    linked++;
    if (rowOfUnit(byId.get(p)!) === want) right++;
  }
  assert.ok(linked > 0);
  console.log(`mock: ${right}/${linked} linked candidate units point into the expected turn`);

  // 改上層：要是之前、別人說的單位；不對就拒絕，存好的修正不動
  const { PUT } = await import('../src/routes/api/runs/[id]/overrides/+server.ts');
  const put = (edits: unknown) => PUT({ params: { id }, request: new Request('http://x/', { method: 'PUT', body: JSON.stringify({ edits }), headers: { 'content-type': 'application/json' } }) } as never) as Promise<Response>;
  const answer = units.find((x) => x.speaker === 'c1' && x.idx > tvbs.idx)!;
  const later = units.find((x) => x.idx > answer.idx && x.speaker === 'c2')!;
  const same = units.find((x) => x.idx < answer.idx && x.speaker === 'c1')!;
  assert.equal((await put({ [answer.id]: { repliesTo: later.id } })).status, 400);
  assert.equal((await put({ [answer.id]: { repliesTo: same.id } })).status, 400);
  assert.equal((await put({ [answer.id]: { repliesTo: tvbs.id }, [`${tvbs.id}:c1`]: { answered: 'implicit' } })).status, 200);
  assert.deepEqual((await runs.getRun(id)).analysis.edits, { [answer.id]: { repliesTo: tvbs.id }, [`${tvbs.id}:c1`]: { answered: 'implicit' } });

  // 討論點：模擬模式下，回應連結連在一起的單位是一個討論點；每個討論點兩個單位以上，編號 p1、p2…
  const points = (await runs.getRun(id)).analysis.points as { id: string; title: string; units: string[] }[];
  assert.ok(points.length > 0);
  assert.deepEqual(points.map((p) => p.id), points.map((_, i) => `p${i + 1}`));
  assert.ok(points.every((p) => p.title && p.units.length >= 2 && p.units.every((u) => byId.has(u))));
  // 改討論點：討論點和單位都要存在；一個單位可以在好幾個討論點，也可以都不在；標題只能改存在的討論點
  assert.equal((await put({ [answer.id]: { points: ['p999'] } })).status, 400);
  assert.equal((await put({ s99999: { points: ['p1'] } })).status, 400);
  assert.equal((await put({ p999: { title: '沒有這個' } })).status, 400);
  assert.equal((await put({ [answer.id]: { points: ['p1', 'p1'] } })).status, 400);
  const two = points.length > 1 ? ['p1', 'p2'] : ['p1'];
  assert.equal((await put({ [answer.id]: { points: two }, [later.id]: { points: [] }, [tvbs.id]: { points: ['p1'] }, p1: { title: '新的標題' } })).status, 200);
  assert.deepEqual((await runs.getRun(id)).analysis.edits, { [answer.id]: { points: two }, [later.id]: { points: [] }, [tvbs.id]: { points: ['p1'] }, p1: { title: '新的標題' } });
  assert.deepEqual((await runs.getRun(id)).analysis.points, points, 'the model points are not changed');
});
