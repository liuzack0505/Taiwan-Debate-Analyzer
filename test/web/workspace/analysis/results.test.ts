// 分析的結果：讀進一份分析、改類別和細節（改回模型的不留）、0.5 秒後才存、清掉時排隊中的不送、
// 只看候選人的單位判斷分類做完了沒有、只重做交鋒時拿掉連線和討論點
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Results } from '#lib/web/workspace/analysis/states/results.svelte.ts';
import type { Label } from '#lib/definition/type/unit.ts';
import { analysisFile, savedRunOf, settings, speakersFile } from '../../../helpers/saved-run.ts';

const cues = Array.from({ length: 6 }, (_, i) => ({
  start: i * 5,
  end: i * 5 + 5,
  text: `這是第${i}句比較長的一句話。`,
}));
const candidates = [{ id: 'c1', number: 1, name: '甲' }];
const label = (id: string, fn: string): Label => ({
  id,
  function: fn,
  functionConfidence: 0.9,
  functionProbs: {},
  topic: 'policy',
  topicConfidence: 0.9,
  target: 'none',
  targetConfidence: 0.9,
  defenseType: 'not_defense',
  defenseConfidence: 0.9,
});
const speakers = speakersFile({
  candidates,
  speakers: ['mod', 'mod', 'c1', 'c1', 'c1', 'c1'],
  marks: [{ cue: 2, speaker: 'c1' }],
});
const g = savedRunOf({
  transcript: { cues },
  speakers,
  analysis: analysisFile({
    groups: [0, 2, 4],
    settings: settings({ minUnitChars: 4 }),
    labels: [
      ['s1', label('s1', 'acclaim')],
      ['s2', label('s2', 'attack')],
    ],
    overrides: [['s2', 'defense']],
    links: [['s2', { replies: [{ unit: 's0', spans: [] }] }]],
    points: [{ id: 'p1', title: '一', units: ['s1', 's2'] }],
  }),
});

let puts: unknown[];
let runId: string | null;
let results: Results;
beforeEach(() => {
  vi.useFakeTimers();
  puts = [];
  runId = 'r1';
  results = new Results({
    api: async (_m, url, body) => void puts.push([url, body]),
    runId: () => runId,
    candidates: () => candidates,
  });
});
afterEach(() => vi.useRealTimers());

test('apply reads the units from the files, the labels, the fixes, the links and the points', () => {
  results.apply(g);
  expect(results.sentences.map((s) => [s.id, s.speaker])).toEqual([
    ['s0', 'mod'],
    ['s1', 'c1'],
    ['s2', 'c1'],
  ]);
  expect([results.eff('s1'), results.eff('s2')]).toEqual(['acclaim', 'defense']);
  expect(results.exchanges.repliesTo('s0')).toEqual(['s2']);
  expect(results.pointChains.map((c) => c.id)).toEqual(['p1']);
  expect([results.groups, results.partial, results.labelsComplete]).toEqual([[0, 2, 4], false, true]);
});

test('a fix back to the model is not kept; fixes are saved together after 0.5 s', async () => {
  results.apply(g);
  results.setOverride('s1', 'attack');
  results.setOverride('s2', 'attack'); // 改回模型的
  results.setEdit('s1', { topic: 'character' });
  await vi.advanceTimersByTimeAsync(499);
  expect(puts).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(puts).toEqual([
    ['/api/runs/r1/overrides', { overrides: [['s1', 'attack']], edits: { s1: { topic: 'character' } } }],
  ]);
  expect(results.overridesSaved).toBe(1);
  expect(results.viewLabels.get('s1')!.topic).toBe('character');
});

test('clear drops every result and the waiting fixes', async () => {
  results.apply(g);
  results.summary = { model: '', at: '', candidates: [] };
  results.setOverride('s1', 'attack');
  results.clear();
  await vi.advanceTimersByTimeAsync(1000);
  expect(puts).toEqual([]);
  expect([
    results.sentences.length,
    results.labels.size,
    results.links.size,
    results.points,
    results.summary,
    results.labelsComplete,
  ]).toEqual([0, 0, 0, null, null, false]);
});

test('without a run or without labels nothing is queued', async () => {
  results.setOverride('s1', 'attack');
  results.apply(g);
  runId = null;
  results.setOverride('s1', 'attack');
  await vi.advanceTimersByTimeAsync(1000);
  expect(puts).toEqual([]);
});

test('a missing label of a candidate unit means the labels are not complete; dropExchanges keeps the labels', () => {
  results.apply(g);
  results.labels.delete('s2');
  expect(results.labelsComplete).toBe(false);
  results.dropExchanges();
  expect([results.links.size, results.points, results.labels.size]).toEqual([0, null, 1]);
});
