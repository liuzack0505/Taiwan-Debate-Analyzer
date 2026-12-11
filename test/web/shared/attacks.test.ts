// 攻擊矩陣每一格的內容：時間順序、回應（被攻擊的人回應這句攻擊的單位，任何類別）、沒有回應、空的一格、手動改類別
import { expect, test } from 'vitest';
import { attackPairs, attacksOf } from '#lib/web/shared/utils/attacks.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';

const s = (id: string, idx: number, speaker: string, start: number): Sentence => ({
  id,
  idx,
  speaker,
  start,
  end: start + 3,
  text: `句子${id}`,
  cue: idx,
});
const lab = (id: string, fn: string, target = 'none'): [string, Label] => [
  id,
  {
    id,
    function: fn,
    functionConfidence: 0.9,
    functionProbs: {},
    topic: 'policy',
    topicConfidence: 0.9,
    target,
    targetConfidence: 0.9,
    defenseType: fn === 'defense' ? 'denial' : 'not_defense',
    defenseConfidence: 0.9,
  },
];

// c2 攻擊 c1 兩次（a2 比 a1 晚說但 id 在前，用來確認依時間排序）、攻擊非候選人一次；c1 回應 a1 兩次（一句防禦、一句反擊）、a2 沒有回應；
// c3 也連到 a1（不是被攻擊的人，不算）；o1 連到 x1（對象不是候選人，沒有回應）
const sentences = [
  s('a2', 0, 'c2', 20),
  s('a1', 1, 'c2', 10),
  s('x1', 2, 'c2', 30),
  s('d2', 3, 'c1', 18),
  s('d1', 4, 'c1', 12),
  s('o1', 5, 'c1', 40),
  s('n1', 6, 'c3', 50),
];
const labels = new Map([
  lab('a2', 'attack', 'c1'),
  lab('a1', 'attack', 'c1'),
  lab('x1', 'attack', 'other_actor'),
  lab('d2', 'attack', 'c2'),
  lab('d1', 'defense'),
  lab('o1', 'defense'),
  lab('n1', 'acclaim'),
]);
const parents: Record<string, string> = { d1: 'a1', d2: 'a1', o1: 'x1', n1: 'a1' };
// 回應一個單位的單位（app 給的是交鋒算的 repliesTo；這裡直接從上面的表做）
const repliesFrom = (m: Record<string, string>) => (id: string) => Object.keys(m).filter((k) => m[k] === id);
const base = { sentences, labels, repliesTo: repliesFrom(parents), eff: (id: string) => labels.get(id)?.function };

test('attacks of one pair come in time order, each with its replies in time order', () => {
  const r = attackPairs({ ...base, attacker: 'c2', target: 'c1' });
  expect(r.map((x) => x.attack.id)).toEqual(['a1', 'a2']);
  expect(r[0].replies.map((d) => d.id)).toEqual(['d1', 'd2']);
  expect(attacksOf({ ...base, attacker: 'c2', target: 'c1' }).map((x) => x.id)).toEqual(['a1', 'a2']);
});

test('an attack with no reply has an empty reply list', () => {
  const r = attackPairs({ ...base, attacker: 'c2', target: 'c1' });
  expect(r[1].replies).toEqual([]);
});

test('a pair without attacks gives nothing; other_actor is a target like a candidate but has no replies', () => {
  expect(attackPairs({ ...base, attacker: 'c1', target: 'c2' }).map((x) => x.attack.id)).toEqual(['d2']);
  const other = attackPairs({ ...base, attacker: 'c2', target: 'other_actor' });
  expect(other.map((x) => x.attack.id)).toEqual(['x1']);
  expect(other[0].replies).toEqual([]); // o1 回應 x1，但對象不是候選人：沒有回應
});

test('a reply of any category counts, but only from the attacked candidate', () => {
  const r = attackPairs({ ...base, attacker: 'c2', target: 'c1' });
  expect(r[0].replies.map((d) => base.eff(d.id))).toEqual(['defense', 'attack']);
  expect(r[0].replies.some((d) => d.id === 'n1')).toBe(false);
});

test('the replies come from the exchange view: another view gives other replies', () => {
  const moved: Record<string, string> = { ...parents, d2: 'a2' };
  const r = attackPairs({ ...base, repliesTo: repliesFrom(moved), attacker: 'c2', target: 'c1' });
  expect(r[0].replies.map((d) => d.id)).toEqual(['d1']);
  expect(r[1].replies.map((d) => d.id)).toEqual(['d2']);
});

test('a manual correction moves a sentence out of the pair (and into it)', () => {
  const out = (id: string) => (id === 'a1' ? 'other' : labels.get(id)?.function);
  expect(attackPairs({ ...base, eff: out, attacker: 'c2', target: 'c1' }).map((x) => x.attack.id)).toEqual(['a2']);
  const into = (id: string) => (id === 'n1' ? 'attack' : labels.get(id)?.function);
  const l2 = new Map(labels);
  l2.set('n1', { ...labels.get('n1')!, target: 'c1' });
  expect(attackPairs({ ...base, labels: l2, eff: into, attacker: 'c3', target: 'c1' }).map((x) => x.attack.id)).toEqual(
    ['n1'],
  );
});
