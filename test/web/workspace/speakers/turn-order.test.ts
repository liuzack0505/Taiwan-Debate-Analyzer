// 發言順序的提醒（turn-order.ts）：輪流發言不提醒；兩位候選人接著講要提醒（沒分類的一輪也看，交叉詰問裡和它的邊上不算）；中間有略過、同一位候選人連著兩輪、主持人交給媒體都不提醒
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { turnOrderChecks } from '#lib/web/workspace/speakers/utils/turn-order.ts';
import type { Section } from '#lib/rule/exchanges.ts';
import type { Turn } from '#lib/rule/turns.ts';

// 一串輪次：每輪 5 個 cue；H 主持人、O 媒體、1 和 2 候選人、x 略過
const turnsOf = (spec: string): Turn[] =>
  [...spec].map((c, i) => ({
    speaker: c === 'H' ? 'mod' : c === 'O' ? 'other' : c === 'x' ? 'other' : `c${c}`,
    from: i * 5,
    to: i * 5 + 4,
    trimmed: c === 'x',
  }));
const sec = (kind: Section['kind'], a: number, b: number): Section => ({ kind, from: a * 5, to: b * 5 + 4 });

test('host and candidates taking turns raise nothing', () => {
  assert.deepEqual(turnOrderChecks(turnsOf('H1H2H1H2'), null), []);
});

test('two candidates in a row are flagged with the kind of the second turn', () => {
  const got = turnOrderChecks(turnsOf('H1H12H2'), [sec('question', 0, 5)]);
  assert.deepEqual(got, [{ prev: 15, at: 20, speakers: ['c1', 'c2'], kind: 'question' }]);
});

test('an unclassified turn is checked too, and its kind is null', () => {
  assert.equal(turnOrderChecks(turnsOf('H12'), null)[0]?.kind, null);
});

test('candidates may follow each other in a cross-examination, and next to its edge', () => {
  const s = [sec('cross', 1, 4)];
  assert.deepEqual(turnOrderChecks(turnsOf('H1212H'), s), []);
  // 段落的邊界常差一輪：交叉詰問旁邊的一對也不算
  assert.deepEqual(turnOrderChecks(turnsOf('H1212'), [sec('statement', 0, 1), sec('cross', 2, 4)]), []);
  assert.deepEqual(turnOrderChecks(turnsOf('H1212'), [sec('cross', 1, 3), sec('question', 4, 4)]), []);
  // 兩輪都不在交叉詰問：算
  assert.equal(turnOrderChecks(turnsOf('H1212'), [sec('statement', 0, 4)]).length, 3);
});

test('the host handing over to the media person is not flagged', () => {
  assert.deepEqual(turnOrderChecks(turnsOf('H1HOH2'), null), []);
});

test('a skipped turn between two candidates hides the pair', () => {
  assert.deepEqual(turnOrderChecks(turnsOf('H1x2H'), null), []);
});

test('the same candidate twice in a row is not flagged', () => {
  assert.deepEqual(turnOrderChecks(turnsOf('H11H'), null), []);
});
