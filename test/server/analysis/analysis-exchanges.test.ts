import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { splitUnits } from '../../helpers/units.ts';
import { full, speakersFile } from '../../helpers/saved-run.ts';

process.env.MOCK = '1';
process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-exchanges-')), 'data');
process.env.ANALYSIS_BATCH = '10';
process.env.ANALYSIS_BATCH_DELAY_MS = '30';

const runs = await import('#lib/server/runs.ts');
type FullRun = import('../../helpers/saved-run.ts').FullRun;
const { buildItems, startAnalysis } = await import('#lib/server/analysis/analysis-job.ts');
const { exchangeView, sectionsFromTurns } = await import('#lib/rule/exchanges.ts');

const fixture = JSON.parse(
  readFileSync(new URL('../../fixtures/taipei-debate-2026.json', import.meta.url), 'utf8'),
) as {
  turns: {
    row: number;
    speaker: string;
    text: string;
    act: string | null;
    section: 'statement' | 'cross' | 'question';
    expectedParentRow: number | null;
  }[];
};
const candidates = [
  { id: 'c1', number: 1, name: '沈伯洋' },
  { id: 'c2', number: 2, name: '蔣萬安' },
];
const sid = (s: string) => (s === '沈伯洋' ? 'c1' : s === '蔣萬安' ? 'c2' : 'mod');
const cues: { start: number; end: number; text: string }[] = [];
const speakerOf: string[] = [];
const rowOf: number[] = [];
const turnRanges: { from: number; to: number }[] = [];
for (const t of fixture.turns) {
  turnRanges.push({ from: cues.length, to: cues.length });
  for (const piece of t.text
    .replace(/\n/g, '')
    .split(/(?<=[，。？！])/)
    .filter((x) => x.trim())) {
    cues.push({ start: cues.length * 2, end: cues.length * 2 + 2, text: piece });
    speakerOf.push(sid(t.speaker));
    rowOf.push(t.row);
  }
  turnRanges.at(-1)!.to = cues.length - 1;
}
const sectionsOfFixture = sectionsFromTurns(
  turnRanges,
  fixture.turns.map((t) => t.section),
);
const transcript = { cues };
const speakers = speakersFile({ candidates, speakers: speakerOf, sections: sectionsOfFixture });

async function readyRun() {
  const { id } = await runs.createRun({ source: { kind: 'youtube' } });
  await runs.completeStage(id, 'transcript', transcript);
  await runs.completeStage(id, 'speakers', speakers, { candidates });
  await splitUnits(id); // 分析要先切好單位
  return id;
}
async function waitFor(id: string, pred: (g: FullRun) => unknown, what: string) {
  for (let i = 0; i < 1200; i++) {
    const g = full(await runs.getRun(id));
    if (pred(g)) return g;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`等不到：${what}`);
}
const status = (s: string) => (g: FullRun) => g.run.stages.analysis.status === s;

test('a media question and the cross-examination: links and points are saved, and no judgment or reaction', {
  timeout: 60000,
}, async () => {
  const id = await readyRun();
  await startAnalysis(id);
  const g = await waitFor(id, status('done'), 'done');
  const a = g.analysis;
  const built = buildItems({ transcript, speakers, groups: a.groups });
  const units = built.sents;
  const links = new Map<string, import('#lib/definition/type/unit.ts').UnitLink>(a.links);
  assert.equal(links.size, units.filter((u) => u.speaker !== 'trimmed').length);
  for (const gone of ['hostActs', 'replies', 'followUps', 'sections', 'roles']) assert.equal(gone in a, false, gone);
  const view = exchangeView(units, links);
  const tvbs = units.find((u) => u.speaker === 'mod' && u.text.includes('會不會更方便'))!;
  assert.equal(view.isQuestion(tvbs.id), true);
  for (const gone of ['judgments', 'reactions']) assert.equal(gone in a, false, gone);

  const byId = new Map(units.map((u) => [u.id, u]));
  const points = a.points as { id: string; title: string; units: string[] }[];
  assert.ok(points.length > 0);
  assert.deepEqual(
    points.map((p) => p.id),
    points.map((_, i) => `p${i + 1}`),
  );
  assert.deepEqual(
    points.map((p) => p.units),
    view.tracks(),
  );
  assert.ok(points.some((p) => p.units.length > 1));
  assert.equal(new Set(points.flatMap((p) => p.units)).size, points.flatMap((p) => p.units).length);
  assert.ok(points.every((p) => p.title && byId.get(p.units[0])!.text.startsWith(p.title.replace(/…$/, ''))));

  const { PUT } = await import('../../../src/routes/api/runs/[id]/overrides/+server.ts');
  const put = (edits: unknown) =>
    PUT({
      params: { id },
      request: new Request('http://x/', {
        method: 'PUT',
        body: JSON.stringify({ edits }),
        headers: { 'content-type': 'application/json' },
      }),
    } as never) as Promise<Response>;
  const answer = units.find((x) => x.speaker === 'c2' && x.idx > tvbs.idx)!;
  assert.equal((await put({ [answer.id]: { topic: 'character' } })).status, 200);
  for (const bad of [
    { [`${tvbs.id}:c2`]: { answered: 'implicit' } },
    { [answer.id]: { repliesTo: tvbs.id } },
    { [answer.id]: { repliesTo: 'none' } },
    { [answer.id]: { points: ['p1'] } },
    { p1: { title: '新的標題' } },
    { [answer.id]: { speechAct: 'question' } },
    { [answer.id]: { followUp: 'challenges' } },
  ])
    assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
  const after = full(await runs.getRun(id)).analysis;
  assert.deepEqual(after.edits, { [answer.id]: { topic: 'character' } });
  assert.deepEqual(after.points, points, 'the points are not changed');
});
