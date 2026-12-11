// 網頁讀到一份分析：單位從讀到的檔案重建（和伺服器分類時同一支 unitsAsAnalysed），不從畫面上現在的講者狀態算；
// 有效類別和改過細節的標記和 effectiveLabels 一樣
import { afterEach, expect, test, vi } from 'vitest';
import { analysisFile, savedRunOf, settings, speakersFile } from '../helpers/saved-run.ts';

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
const { effectiveLabels, unitsAsAnalysed } = await import('#lib/rule/saved-run.ts');
type Label = import('#lib/definition/type/unit.ts').Label;

const cues = Array.from({ length: 12 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: `這是第${i}句比較長的一句話。`,
}));
const candidates = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const who = (marks: [number, string][]) => cues.map((_, i) => marks.filter(([c]) => c <= i).at(-1)?.[1] ?? 'mod');
const label = (id: string, fn: string): Label => ({
  id,
  function: fn,
  functionConfidence: 0.4,
  functionProbs: {},
  topic: 'policy',
  topicConfidence: 0.8,
  target: 'none',
  targetConfidence: 0.8,
  defenseType: 'not_defense',
  defenseConfidence: 0.8,
});

let app: InstanceType<typeof AppState>;
afterEach(() => {
  for (const j of Object.values(app.jobs)) j.stop();
});

test('a loaded analysis shows the units rebuilt from its files, every label is one of them, and the effective labels agree', async () => {
  app = new AppState();
  // 先打開一筆講者不一樣的（畫面上的講者狀態是這一筆的）
  const first = speakersFile({
    candidates,
    speakers: who([
      [2, 'c1'],
      [6, 'c2'],
    ]),
    marks: [
      { cue: 2, speaker: 'c1' },
      { cue: 6, speaker: 'c2' },
    ],
  });
  await app.openRun(
    'r1',
    savedRunOf({ transcript: { cues }, speakers: first }, { analysis: 'pending', summary: 'pending' }) as never,
  );

  const speakers = speakersFile({
    candidates,
    speakers: who([
      [4, 'c1'],
      [8, 'c2'],
    ]),
    marks: [
      { cue: 4, speaker: 'c1' },
      { cue: 8, speaker: 'c2' },
    ],
  });
  const groups = [0, 2, 4, 6, 8, 10];
  const base = {
    transcript: { cues },
    speakers,
    analysis: analysisFile({ groups, settings: settings({ minUnitChars: 4 }) }),
  };
  const units = unitsAsAnalysed(base);
  const cand = units.filter((u) => u.speaker !== 'mod');
  const analysis = analysisFile({
    groups,
    settings: settings({ minUnitChars: 4 }),
    labels: cand.map((u) => [u.id, label(u.id, 'attack')]),
    overrides: [[cand[0].id, 'acclaim']],
    edits: { [cand[1].id]: { topic: 'character' } },
  });
  const g = savedRunOf({ transcript: { cues }, speakers, analysis });
  app.results.apply(g);

  expect(app.results.sentences.map((s) => [s.id, s.speaker, s.text])).toEqual(
    unitsAsAnalysed(g as never).map((s) => [s.id, s.speaker, s.text]),
  );
  expect(app.results.sentences).not.toEqual(app.unitPlan.units); // 畫面上的講者狀態是前一筆的：不從那裡算
  const ids = new Set(app.results.sentences.map((s) => s.id));
  expect(analysis.labels.every(([id]) => ids.has(id))).toBe(true);

  const eff = effectiveLabels(analysis);
  for (const u of cand) {
    expect(app.results.eff(u.id)).toBe(eff.fn(u.id));
    expect(app.results.viewLabels.get(u.id)).toEqual(eff.labels.get(u.id));
  }
});
