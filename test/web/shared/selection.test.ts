// 選擇的規則：一個圈、夾在範圍裡、兩端停住、主張的鍵、單位在哪些討論點、統計的矩陣選哪一格
import { expect, test } from 'vitest';
import {
  cellOrFirst,
  clampIndex,
  currentPoint,
  cycle,
  ideaKey,
  ideaOf,
  parseIdeaKey,
  pointForUnit,
  pointsOfUnit,
  stepIndex,
  wrap,
} from '#lib/web/shared/utils/selection.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';

test('wrap loops both ways and gives 0 for nothing', () => {
  expect([wrap(3, 3), wrap(-1, 3), wrap(4, 3), wrap(0, 0)]).toEqual([0, 2, 1, 0]);
});

test('clampIndex keeps a position inside a shorter list', () => {
  expect([clampIndex(5, 3), clampIndex(1, 3), clampIndex(2, 0)]).toEqual([2, 1, 0]);
});

test('stepIndex wraps for the explore panel and stops at the ends for the stats panel', () => {
  expect([stepIndex(0, -1, 3, 'wrap'), stepIndex(2, 1, 3, 'wrap')]).toEqual([2, 0]);
  expect([stepIndex(0, -1, 3, 'stop'), stepIndex(2, 1, 3, 'stop'), stepIndex(1, 1, 3, 'stop')]).toEqual([0, 2, 2]);
});

test('cycle gives the next value in a loop, from the first when the current one is not there', () => {
  const kinds = ['all', 'statement', 'question', 'cross'];
  expect([cycle(kinds, 'cross', 1), cycle(kinds, 'all', -1), cycle(kinds, 'gone', 1)]).toEqual([
    'all',
    'cross',
    'statement',
  ]);
});

test('the idea key round-trips and ideaOf keeps only the units that are still there', () => {
  expect(parseIdeaKey(ideaKey('c1', 2, 0))).toEqual({ cand: 'c1', dir: 2, idea: 0 });
  const summary: SummaryFile = {
    model: '',
    at: '',
    candidates: [
      { id: 'c1', inputIds: [], directions: [{ title: 't', ideas: [{ text: '蓋捷運', sentenceIds: ['s1', 's9'] }] }] },
    ],
  };
  expect(ideaOf(summary, 'c1|0|0', (id) => id !== 's9')).toEqual({ text: '蓋捷運', ids: ['s1'] });
  expect(ideaOf(summary, 'c1|0|0')!.ids).toEqual(['s1', 's9']);
  expect(ideaOf(summary, 'c2|0|0')).toBeNull();
  expect(ideaOf(null, 'c1|0|0')).toBeNull();
});

test('a clicked unit opens the current point when it holds the unit, else the first point that does', () => {
  const pointsOf = pointsOfUnit([
    { id: 'p1', ids: ['s1', 's2'] },
    { id: 'p2', ids: ['s2', 's3'] },
  ]);
  expect(pointsOf.get('s2')).toEqual(['p1', 'p2']);
  expect([
    pointForUnit(pointsOf, 'p2', 's2'),
    pointForUnit(pointsOf, 'p2', 's1'),
    pointForUnit(pointsOf, null, 's3'),
    pointForUnit(pointsOf, 'p1', 's7'),
  ]).toEqual(['p2', 'p1', 'p2', null]);
  expect(currentPoint([{ id: 'p1' }, { id: 'p2' }], 'p2')!.id).toBe('p2');
  expect(currentPoint([{ id: 'p1' }], 'gone')!.id).toBe('p1');
  expect(currentPoint([], 'p1')).toBeNull();
});

test('the stats matrix keeps the picked cell while it has attacks, else falls back to the first', () => {
  const count = (c: string) => (c === 'empty' ? 0 : 1);
  expect([
    cellOrFirst('a', count, 'f'),
    cellOrFirst('empty', count, 'f'),
    cellOrFirst(null, count, 'f'),
    cellOrFirst(null, count, null),
  ]).toEqual(['a', 'f', 'f', null]);
});
