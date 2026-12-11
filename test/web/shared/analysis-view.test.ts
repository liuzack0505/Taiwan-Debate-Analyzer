// 兩個網站看同一份分析：本機網站（openRun → app.analysis）和公開網站（資料包 → bundleView）
// 要給出一樣的單位、類別、主題、段落、討論線、討論點、攻擊和回應、政見摘要和候選人。卡片不比（每個網站有自己的卡片）
import { afterEach, expect, test, vi } from 'vitest';
import type { AnalysisView } from '#lib/web/shared/utils/analysis-view.ts';
import { sectionAt } from '#lib/rule/exchanges.ts';
import type { Segment } from '#lib/definition/type/speaker.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, UnitLink } from '#lib/definition/type/unit.ts';
import { analysisFile, savedRunOf, settings, speakersFile } from '../../helpers/saved-run.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => (url.endsWith('/progress') ? { running: false } : url === '/api/runs' ? { runs: [] } : {}),
  })),
);
const { AppState } = await import('#lib/web/app.svelte.ts');
const { runBundle } = await import('#lib/rule/publish.ts');
const { analysedRun } = await import('#lib/rule/saved-run.ts');
const { bundleView } = await import('../../../src/public/lib/adapt.ts');

// 一個 cue 一個單位。s0 是開場前略過的內容；主持人問（s1），兩位候選人互相攻擊和回應，
// 一句攻擊非候選人（s7），一句被使用者改成自我宣揚（s8），兩句改了細節（s9 的主題、s10 的防禦方式）
const plan: [string, string, string?][] = [
  ['mod', ''],
  ['mod', ''],
  ['c1', 'acclaim'],
  ['c1', 'attack', 'c2'],
  ['c2', 'defense'],
  ['c2', 'attack', 'c1'],
  ['c1', 'defense'],
  ['c1', 'attack', 'other_actor'],
  ['c2', 'attack', 'c1'],
  ['c1', 'acclaim'],
  ['c2', 'defense'],
  ['mod', ''],
];
const cues = plan.map((_, i) => ({
  start: i * 10,
  end: i * 10 + 9,
  text: `這是第${i}段發言，內容夠長，不會併到旁邊。`,
}));
const candidates = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const label = (id: string, fn: string, target = 'none'): Label => ({
  id,
  function: fn,
  functionConfidence: 0.8,
  functionProbs: {},
  topic: 'policy',
  topicConfidence: 0.7,
  target,
  targetConfidence: 0.8,
  defenseType: fn === 'defense' ? 'denial' : 'not_defense',
  defenseConfidence: 0.8,
});
const skipped: Segment = {
  state: 0,
  speaker: 'mod',
  from: 0,
  to: 0,
  time: { start: 0, end: 9 },
  trimmed: true,
  reason: 'pre-show',
  note: null,
} as Segment;
const re = (unit: string): { unit: string; spans: [number, number][] } => ({ unit, spans: [] });
const links: [string, UnitLink][] = [
  ['s1', { asks: true }],
  ['s2', { replies: [re('s1')] }],
  ['s4', { replies: [re('s3')] }],
  ['s6', { replies: [re('s5')] }],
  ['s9', { setup: 's10' }],
  ['s10', { replies: [re('s8')] }],
];
const summary: SummaryFile = {
  model: 'fake',
  at: 'x',
  candidates: [
    {
      id: 'c1',
      inputIds: ['s2', 's9'],
      directions: [{ title: '交通', ideas: [{ text: '蓋捷運', sentenceIds: ['s2'] }] }],
    },
  ],
};

const saved = savedRunOf({
  transcript: { cues, videoId: 'vid' },
  speakers: speakersFile({
    candidates,
    speakers: plan.map(([sp]) => sp),
    marks: [{ cue: 2, speaker: 'c1' }],
    segments: [skipped],
    sections: [
      { from: 1, to: 6, kind: 'statement' },
      { from: 7, to: 11, kind: 'cross' },
    ],
  }),
  analysis: analysisFile({
    groups: cues.map((_, i) => i),
    settings: settings({ minUnitChars: 4 }),
    labels: plan.flatMap(([sp, fn, t], i) =>
      sp.startsWith('c') ? [[`s${i}`, label(`s${i}`, fn, t)] as [string, Label]] : [],
    ),
    overrides: [['s8', 'acclaim']],
    edits: { s9: { topic: 'character' }, s10: { defenseType: 'shift_blame' } },
    links,
    points: [
      { id: 'p1', title: '開場的問題', units: ['s1', 's2'] },
      { id: 'p2', title: '互相攻擊', units: ['s3', 's4', 's5', 's6'] },
    ],
  }),
  summary,
});

let app: InstanceType<typeof AppState>;
afterEach(() => {
  for (const j of Object.values(app.jobs)) j.stop();
});

async function views(): Promise<{ live: AnalysisView; pub: AnalysisView }> {
  app = new AppState();
  await app.openRun('r1', saved);
  return { live: app.analysis, pub: bundleView(runBundle('r1', analysedRun(saved)!)) };
}

test('the fixture has what the contract needs: skipped content, edits, overrides, sections, links, points and a summary', async () => {
  const { live } = await views();
  expect(app.results.sentences[0].speaker).toBe('trimmed');
  expect(live.units.map((s) => s.id)).not.toContain('s0');
  expect(live.eff('s8')).toBe('acclaim');
  expect(live.labels.get('s9')!.topic).toBe('character');
  expect(live.points!.length).toBe(2);
  expect(live.summary!.candidates.length).toBe(1);
});

test('the app and the public site give the same units, categories and labels', async () => {
  const { live, pub } = await views();
  const unit = (v: AnalysisView) => v.units.map((s) => [s.id, s.speaker, s.text, s.start, s.end]);
  expect(unit(pub)).toEqual(unit(live));
  const pick = (l?: { topic: string; target: string; defenseType: string }) =>
    l ? { topic: l.topic, target: l.target, defenseType: l.defenseType } : undefined;
  for (const s of live.units) {
    expect(pub.eff(s.id), s.id).toBe(live.eff(s.id));
    expect(pick(pub.labels.get(s.id)), s.id).toEqual(pick(live.labels.get(s.id)));
    expect(pub.byId.get(s.id)!.text).toBe(live.byId.get(s.id)!.text);
  }
});

test('the app and the public site give the same section of each unit, the same tracks and the same points', async () => {
  const { live, pub } = await views();
  const kinds = (v: AnalysisView) => v.units.map((s) => [s.id, sectionAt(v.sections, s.cue)]);
  expect(kinds(pub)).toEqual(kinds(live));
  expect(kinds(live).map(([, k]) => k)).toContain('cross');
  expect(pub.exchanges.tracks()).toEqual(live.exchanges.tracks());
  const points = (v: AnalysisView) =>
    v.points!.map((p) => ({ id: p.id, title: p.title, ids: p.ids, parent: p.parent, layer: p.layer }));
  expect(points(pub)).toEqual(points(live));
});

test('the app and the public site give the same attacks and replies for every pair, and the same summary and candidates', async () => {
  const { live, pub } = await views();
  const cands = (v: AnalysisView) => v.cands.map((c) => [c.id, c.label]);
  expect(cands(pub)).toEqual(cands(live));
  let found = 0;
  for (const a of live.cands) {
    for (const t of [...live.cands.map((c) => c.id), 'other_actor']) {
      const pairs = (v: AnalysisView) => v.attacks(a.id, t).map((x) => [x.attack.id, x.replies.map((r) => r.id)]);
      expect(pairs(pub), `${a.id} → ${t}`).toEqual(pairs(live));
      found += pairs(live).length;
    }
  }
  expect(found).toBe(3); // s3、s5、s7（s8 改成了自我宣揚）
  const ideas = (v: AnalysisView) => v.summary!.candidates.map((c) => ({ id: c.id, directions: c.directions }));
  expect(ideas(pub)).toEqual(ideas(live));
  expect(pub.videoId).toBe(live.videoId);
});
