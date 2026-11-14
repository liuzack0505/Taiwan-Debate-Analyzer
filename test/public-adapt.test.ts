// 公開網站的資料：資料包 → 共用元件和探索頁要的資料。連結的種類和本機網站用同一支規則；探索頁那一份唯讀、沒有信心
import { expect, test } from 'vitest';
import { exchangeView } from '../src/lib/shared/exchanges.ts';
import { toView } from '../src/public/lib/adapt.ts';
import { fixtureBundle, fixtureBundleExchanges } from './helpers/examples.ts';

const b = fixtureBundleExchanges('x', '市長候選人辯論會');
const view = toView(b);

test('the bundle of the fixture names the moderator question', () => {
  expect(b.hostQuestions).toEqual(['s3']);
});

test('the explore source has the units, the sections, the names, the video and the points as chains', () => {
  const ex = view.explore;
  expect('edit' in ex).toBe(false);
  expect(ex.points!.map((p) => [p.id, p.title, p.ids])).toEqual([['p1', '捷運的經費', ['s2', 's6']], ['p2', '改善通勤的做法', ['s3', 's4', 's5', 's6', 's7', 's8', 's9']]]);
  // 上層在同一個討論點才連：s6 回應 s2，在 p1 連著，在 p2 是最上層
  expect(ex.points![0].parent).toEqual({ s6: 's2' });
  expect(ex.points![1].parent).toEqual({ s4: 's3', s5: 's3', s7: 's4', s8: 's7', s9: 's8' });
  expect(toView(fixtureBundle('y', '沒有回應的')).explore.points).toBeNull();
  expect(ex.sentences.map((s) => s.id)).toEqual(b.sentences.map((s) => s.id));
  expect(ex.sections).toEqual(b.sections);
  expect(ex.videoId).toBe('Uu0abOLw5bs');
  expect(ex.hasExchanges).toBe(true);
  expect(ex.who('c1').name).toBe('林志明');
  expect(ex.L('function', 'attack')).toBe('攻擊');
  expect(ex.parentOf('s4')).toBe('s3');
  expect(ex.judgmentOf('s3:c2')).toEqual({ answered: 'none', nonReply: 'political_point' });
  expect(ex.followUpOf('s9')).toBe('challenges');
});

test('question units and link kinds: the moderator question from the bundle, the candidate questions from the speech act', () => {
  const ex = view.explore;
  expect(ex.isQuestion('s3')).toBe(true); // 主持人的提問
  expect(ex.isQuestion('s0')).toBe(false); // 主持人的程序
  expect(ex.isQuestion('s7')).toBe(true); // 候選人的問題
  expect(ex.linkKind('s4', 's3')).toBe('answer'); // 回答媒體提問
  expect(ex.linkKind('s5', 's3')).toBe('answer');
  expect(ex.linkKind('s8', 's7')).toBe('rebut'); // 交叉詰問：s7 在回答的人的輪次裡，不開始回答範圍
  expect(ex.linkKind('s6', 's2')).toBe('rebut'); // 跨段落
});

test('the link kinds are the same as the rules of the app give for the same data', () => {
  const labels = view.labels;
  const app = exchangeView(view.sentences, view.sections, {
    speechActOf: (id) => labels.get(id)?.speechAct,
    hostActOf: (id) => (id === 's3' ? 'question' : 'procedural'),
    isAttack: (id) => labels.get(id)?.function === 'attack',
    parentOf: view.parentOf,
  });
  for (const u of view.sentences) {
    const p = view.parentOf(u.id);
    if (p) expect(view.explore.linkKind(u.id, p), `${u.id} → ${p}`).toBe(app.linkKind(u.id, p));
  }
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
