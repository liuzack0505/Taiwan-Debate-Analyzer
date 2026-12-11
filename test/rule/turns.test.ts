// 輪次的每一種（rule/turns.ts）：同一份有略過、有空 cue 的逐字稿，每一種都照自己的規則分輪
import { expect, test } from 'vitest';
import { exchangeTurns, sectionTurns, speakingOrder, splitTurns, turns } from '#lib/rule/turns.ts';

// 0–1 主持人；2 甲；3 空的（甲）；4 甲；5 甲（略過）；6–7 甲；8 乙
const text = [
  '主持人開場說明今天的規則。',
  '請一號候選人發言。',
  '我是一號候選人甲。',
  '',
  '我要談交通政策。',
  '這段被略過了不要分析。',
  '接著談住宅政策。',
  '謝謝大家的支持。',
  '我是二號候選人乙。',
];
const cues = text.map((t, i) => ({ start: i, end: i + 1, text: t }));
const speakers = ['mod', 'mod', 'c1', 'c1', 'c1', 'c1', 'c1', 'c1', 'c2'];
const trimmed = speakers.map((_, i) => i === 5);
const who = speakers.map((sp, i) => (trimmed[i] ? 'trimmed' : sp));

test('speaker turns: same speaker and same skipped state, empty cues included', () => {
  expect(turns(cues, speakers, trimmed).map((t) => [t.speaker, t.from, t.to, t.trimmed])).toEqual([
    ['mod', 0, 1, false],
    ['c1', 2, 4, false],
    ['c1', 5, 5, true],
    ['c1', 6, 7, false],
    ['c2', 8, 8, false],
  ]);
});

test('section turns drop the skipped turn and turns with no text', () => {
  const blank = cues.map((c, i) => (i === 8 ? { ...c, text: ' ' } : c));
  expect(sectionTurns(blank, speakers, trimmed).map((t) => [t.speaker, t.from, t.to])).toEqual([
    ['mod', 0, 1],
    ['c1', 2, 4],
    ['c1', 6, 7],
  ]);
});

test('split turns: non-empty cues only, an empty cue does not break a turn, a skipped cue does', () => {
  expect(splitTurns(cues, who).map((t) => [t.speaker, t.cues])).toEqual([
    ['mod', [0, 1]],
    ['c1', [2, 4]],
    ['c1', [6, 7]],
    ['c2', [8]],
  ]);
});

const u = (id: string, speaker: string) => ({ id, speaker });
const units = [u('a', 'mod'), u('b', 'c1'), u('x', 'trimmed'), u('c', 'c1'), u('d', 'c2')];

test('exchange turns: a skipped unit ends a turn and is left out', () => {
  expect(exchangeTurns(units).map((t) => [t.speaker, t.units.map((x) => x.id)])).toEqual([
    ['mod', ['a']],
    ['c1', ['b']],
    ['c1', ['c']],
    ['c2', ['d']],
  ]);
});

test('speaking order: skipped units are dropped first, so 甲, skipped, 甲 is one turn', () => {
  const { turnOf, speakers: order } = speakingOrder(units);
  expect(order).toEqual(['mod', 'c1', 'c2']);
  expect([...turnOf]).toEqual([
    ['a', 0],
    ['b', 1],
    ['c', 1],
    ['d', 2],
  ]);
});
