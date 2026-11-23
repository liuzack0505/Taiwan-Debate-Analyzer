// 公開網站的資料：資料包 → 共用元件和探索頁要的資料。連線的畫面和本機網站用同一支、從資料包的連線算；探索頁那一份唯讀、沒有信心
import { expect, test } from 'vitest';
import { exchangeView } from '../src/lib/shared/exchanges.ts';
import { toView } from '../src/public/lib/adapt.ts';
import { fixtureBundle, fixtureBundleExchanges } from './helpers/examples.ts';

const b = fixtureBundleExchanges('x', '市長候選人辯論會');
const view = toView(b);

test('the bundle of the fixture has the links of the units', () => {
  expect(b.links!.s3).toEqual({ asks: true });
  expect(b.links!.s6).toEqual({ replies: [{ unit: 's2', spans: [[0, 10]] }, { unit: 's3', spans: [] }] });
  expect(b.links!.s0).toBeUndefined(); // 沒有連線的不放
  expect(b.links!.s2).toBeUndefined(); // 被回應的攻擊自己沒有連線
  expect('roles' in b).toBe(false);
});

test('the explore source has the units, the sections, the names, the video and the points as chains', () => {
  const ex = view.explore;
  expect('edit' in ex).toBe(false);
  expect(ex.points!.map((p) => [p.id, p.title, p.ids])).toEqual([['p1', '改善通勤的做法', ['s2', 's3', 's4', 's5', 's6']], ['p2', '捷運的經費', ['s7', 's8', 's9']]]);
  // 每條回應的連線是圖上的一條線：s6 有兩個上層（s2 和 s3），樹狀清單裡接在第一個下面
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
  expect(toView(fixtureBundle('y', '沒有回應的')).explore.points).toBeNull();
  expect(ex.sentences.map((s) => s.id)).toEqual(b.sentences.map((s) => s.id));
  expect(ex.sections).toEqual(b.sections);
  expect(ex.videoId).toBe('Uu0abOLw5bs');
  expect(ex.hasExchanges).toBe(true);
  expect(ex.who('c1').name).toBe('林志明');
  expect(ex.L('function', 'attack')).toBe('攻擊');
  expect(ex.L('reaction', 'challenges')).toBe('質疑回答');
  expect(ex.judgmentOf('s3:c2')).toEqual({ answered: 'none', nonReply: 'political_point' });
  expect(ex.reactionOf('s9')).toBe('challenges');
  expect(ex.reactionOf('s8')).toBeNull();
});

test('questions and tags come from the links of the bundle', () => {
  const x = view.explore.exchanges;
  expect(x.isQuestion('s3')).toBe(true); // 主持人的提問
  expect(x.isQuestion('s0')).toBe(false); // 主持人的程序
  expect(x.isQuestion('s7')).toBe(true); // 候選人的問題
  expect(x.isQuestion('s2')).toBe(false); // 攻擊
  expect(['s2', 's4', 's6', 's7', 's8', 's9', 's1'].map(x.replyKind)).toEqual([null, 'response', 'response', null, 'response', 'reaction', null]);
  expect(x.repliesTo('s2')).toEqual(['s6']); // 攻擊的回應（跨段落）
});

test('the tracks, the evidence and the reactions are the same as the app computes from the same links', () => {
  const app = exchangeView(view.sentences, new Map(Object.entries(b.links!)));
  expect(view.exchanges.tracks()).toEqual(app.tracks());
  expect(view.exchanges.evidence()).toEqual(app.evidence());
  expect(view.exchanges.reactions()).toEqual(app.reactions());
  expect(view.exchanges.tracks()).toEqual(b.points!.map((p) => p.units)); // 資料包的討論線就是連線連在一起的單位
  expect(view.exchanges.reactions()).toEqual([{ unit: 's9', exchange: 's7', reply: ['s8'] }]);
  expect(view.exchanges.evidence()).toEqual([{ question: 's3', candidate: 'c1', units: ['s4', 's6'] }, { question: 's3', candidate: 'c2', units: ['s5'] }, { question: 's7', candidate: 'c1', units: ['s8'] }]);
});

test('the hover card has the category and the topic with no confidence and no model line', () => {
  expect(view.explore.card('s2')).toEqual({ fn: { value: 'attack', model: 'attack', changed: false }, topic: { value: 'policy', model: 'policy', changed: false } });
  expect(view.explore.card('s0')).toBeNull(); // 主持人沒有分類
});

test('the summary has the shape of the shared component; a bundle without a summary has none', () => {
  const s = toView(fixtureBundle('y', '政見會')).summary!;
  expect(s.candidates.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
  expect(s.candidates[0].directions[0]).toEqual({ title: '交通', ideas: [{ text: '捷運綠線在任內動工', sentenceIds: ['s1'] }] });
  expect(view.summary).toBeNull();
  expect(toView(fixtureBundle('y', '政見會')).explore.hasExchanges).toBe(false);
});
