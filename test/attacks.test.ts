// 攻擊矩陣每一格的內容：時間順序、回應、沒有回應、空的一格、手動改類別
import { expect, test } from 'vitest';
import { attackPairs } from '../src/lib/shared/attacks.ts';
import type { Label, Sentence } from '../src/lib/shared/types.ts';

const s = (id: string, idx: number, speaker: string, start: number): Sentence => ({ id, idx, speaker, start, end: start + 3, text: `句子${id}`, cue: idx });
const lab = (id: string, fn: string, target = 'none'): [string, Label] => [id, { id, function: fn, functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target, targetConfidence: 0.9, defenseType: fn === 'defense' ? 'denial' : 'not_defense', defenseConfidence: 0.9, hasEvidence: 0, isPromise: 0 }];

// c2 攻擊 c1 兩次（a2 比 a1 晚說但 id 在前，用來確認依時間排序）、攻擊非候選人一次；c1 回應 a1 兩次、a2 沒有回應
const sentences = [s('a2', 0, 'c2', 20), s('a1', 1, 'c2', 10), s('x1', 2, 'c2', 30), s('d2', 3, 'c1', 18), s('d1', 4, 'c1', 12), s('o1', 5, 'c1', 40), s('n1', 6, 'c3', 50)];
const labels = new Map([lab('a2', 'attack', 'c1'), lab('a1', 'attack', 'c1'), lab('x1', 'attack', 'other_actor'), lab('d2', 'defense'), lab('d1', 'defense'), lab('o1', 'defense'), lab('n1', 'acclaim')]);
const links = new Map([['d1', 'a1'], ['d2', 'a1'], ['o1', 'x1']]);
const base = { sentences, labels, links, eff: (id: string) => labels.get(id)?.function };

test('attacks of one pair come in time order, each with its replies in time order', () => {
  const r = attackPairs({ ...base, attacker: 'c2', target: 'c1' });
  expect(r.map((x) => x.attack.id)).toEqual(['a1', 'a2']);
  expect(r[0].replies.map((d) => d.id)).toEqual(['d1', 'd2']);
});

test('an attack with no linked defense has an empty reply list', () => {
  const r = attackPairs({ ...base, attacker: 'c2', target: 'c1' });
  expect(r[1].replies).toEqual([]);
});

test('a pair without attacks gives nothing, and other_actor is a target like a candidate', () => {
  expect(attackPairs({ ...base, attacker: 'c1', target: 'c2' })).toEqual([]);
  expect(attackPairs({ ...base, attacker: 'c2', target: 'other_actor' }).map((x) => x.attack.id)).toEqual(['x1']);
});

test('only defense sentences count as replies', () => {
  const eff = (id: string) => (id === 'd2' ? 'other' : labels.get(id)?.function);
  const r = attackPairs({ ...base, eff, attacker: 'c2', target: 'c1' });
  expect(r[0].replies.map((d) => d.id)).toEqual(['d1']);
});

test('a manual correction moves a sentence out of the pair (and into it)', () => {
  const out = (id: string) => (id === 'a1' ? 'other' : labels.get(id)?.function);
  expect(attackPairs({ ...base, eff: out, attacker: 'c2', target: 'c1' }).map((x) => x.attack.id)).toEqual(['a2']);
  const into = (id: string) => (id === 'n1' ? 'attack' : labels.get(id)?.function);
  const l2 = new Map(labels);
  l2.set('n1', { ...labels.get('n1')!, target: 'c1' });
  expect(attackPairs({ ...base, labels: l2, eff: into, attacker: 'c3', target: 'c1' }).map((x) => x.attack.id)).toEqual(['n1']);
});
