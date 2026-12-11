import { expect, test } from 'vitest';
import { exchangeView } from '#lib/rule/exchanges.ts';
import { bundleView } from '../../src/public/lib/adapt.ts';
import { fixtureBundle, fixtureBundleExchanges } from '../helpers/examples.ts';

const b = fixtureBundleExchanges('x', '市長候選人辯論會');
const view = bundleView(b);

test('the bundle of the fixture has the links of the units', () => {
  expect(b.links!.s3).toEqual({ asks: true });
  expect(b.links!.s6).toEqual({
    replies: [
      { unit: 's2', spans: [[0, 10]] },
      { unit: 's3', spans: [] },
    ],
  });
  expect(b.links!.s0).toBeUndefined();
  expect(b.links!.s2).toBeUndefined();
  expect('roles' in b).toBe(false);
});

test('the view has the units, the sections, the names, the video and the points as chains', () => {
  const ex = view;
  expect('edit' in ex).toBe(false);
  expect(ex.points!.map((p) => [p.id, p.title, p.ids])).toEqual([
    ['p1', '改善通勤的做法', ['s2', 's3', 's4', 's5', 's6']],
    ['p2', '捷運的經費', ['s7', 's8', 's9']],
  ]);
  expect(ex.points![0].edges).toEqual([
    { from: 's3', to: 's4', kind: 'reply', spans: [] },
    { from: 's3', to: 's5', kind: 'reply', spans: [] },
    { from: 's2', to: 's6', kind: 'reply', spans: [[0, 10]] },
    { from: 's3', to: 's6', kind: 'reply', spans: [] },
  ]);
  expect(ex.points![0].parent).toEqual({ s4: 's3', s5: 's3', s6: 's2' });
  expect(ex.points![0].layer).toEqual({ s2: 0, s3: 0, s4: 1, s5: 1, s6: 1 });
  expect(ex.points![1].parent).toEqual({ s8: 's7', s9: 's8' });
  expect(ex.points![1].layer).toEqual({ s7: 0, s8: 1, s9: 2 });
  expect(bundleView(fixtureBundle('y', '沒有回應的')).points).toBeNull();
  expect(ex.units.map((s) => s.id)).toEqual(b.sentences.map((s) => s.id));
  expect(ex.sections).toEqual(b.sections);
  expect(ex.videoId).toBe('Uu0abOLw5bs');
  expect(ex.who('c1').name).toBe('林志明');
  expect(ex.L('function', 'attack')).toBe('攻擊');
  expect(ex.L('reaction', 'challenges')).toBe('challenges');
  for (const gone of ['judgmentOf', 'judgmentKeys', 'reactionOf']) expect(gone in ex).toBe(false);
});

test('questions come from the links of the bundle', () => {
  const x = view.exchanges;
  expect(x.isQuestion('s3')).toBe(true);
  expect(x.isQuestion('s0')).toBe(false);
  expect(x.isQuestion('s7')).toBe(true);
  expect(x.isQuestion('s2')).toBe(false);
  expect(x.repliesTo('s2')).toEqual(['s6']);
});

test('the tracks are the same as the app computes from the same links', () => {
  const app = exchangeView(view.units, new Map(Object.entries(b.links!)));
  expect(view.exchanges.tracks()).toEqual(app.tracks());
  expect(view.exchanges.tracks()).toEqual(b.points!.map((p) => p.units));
});

test('the hover card has the category and the topic with the confidence of the bundle and no model line', () => {
  expect(view.card('s2')).toEqual({
    fn: { value: 'attack', model: 'attack', changed: false, conf: 0.9 },
    topic: { value: 'policy', model: 'policy', changed: false, conf: 0.9 },
  });
  const re = structuredClone(b);
  re.labels.s2.sure = { function: { rechecked: true }, topic: { conf: 0.4, rechecked: true } };
  const other = Object.keys(re.labels).find((k) => k !== 's2')!;
  delete re.labels[other].sure;
  const v = bundleView(re);
  expect(v.card('s2')).toEqual({
    fn: { value: 'attack', model: 'attack', changed: false, rechecked: true },
    topic: { value: 'policy', model: 'policy', changed: false, conf: 0.4, rechecked: true },
  });
  for (const f of Object.values(v.card(other)!)) expect(Object.keys(f).sort()).toEqual(['changed', 'model', 'value']);
  expect(view.card('s0')).toBeNull();
});

test('the summary has the shape of the shared component; a bundle without a summary has none', () => {
  const s = bundleView(fixtureBundle('y', '政見會')).summary!;
  expect(s.candidates.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
  expect(s.candidates[0].directions[0]).toEqual({
    title: '交通',
    ideas: [{ text: '捷運綠線在任內動工', sentenceIds: ['s1'] }],
  });
  expect(view.summary).toBeNull();
});

test('the labels have only the topic, the target and the defense type; the category comes from eff and nothing is faked', () => {
  for (const [id, l] of view.labels) {
    expect(Object.keys(l).sort()).toEqual(['defenseType', 'target', 'topic']);
    expect(view.eff(id)).toBe(b.labels[id].function);
  }
  expect(view.eff('s0')).toBeUndefined();
  expect(view.byId.get('s2')!.text).toBe(b.sentences.find((s) => s.id === 's2')!.text);
});
