// 這一筆現在的單位（unitPlan）：字數的規則、每一輪對上的單位、分組、還沒切的輪次用句子、切的計數
import { expect, test } from 'vitest';
import { buildSentences, MIN_UNIT_CHARS } from '#lib/rule/segment.ts';
import { splitTurns } from '#lib/rule/turns.ts';
import { unitPlan, unitsMinChars, type UnitsFile } from '#lib/rule/units.ts';

// 主持人 0–1、甲 2–5、略過 6、甲 7–8；每句都夠長，不會被併掉
const cues = Array.from({ length: 9 }, (_, i) => ({ start: i, end: i + 1, text: `這是第${i}句比較長的發言內容。` }));
const who = ['mod', 'mod', 'c1', 'c1', 'c1', 'c1', 'trimmed', 'c1', 'c1'];
const sc = { cues, who };
const turnsNow = splitTurns(cues, who);
const unitsFor = (starts: Record<number, number[]>, fallback: number[] = [], minUnitChars?: number): UnitsFile => ({
  model: 'm',
  minUnitChars,
  turns: turnsNow
    .filter((t) => starts[t.cues[0]])
    .map((t) => ({
      speaker: t.speaker,
      from: t.cues[0],
      to: t.cues.at(-1)!,
      starts: starts[t.cues[0]],
      fallback: fallback.includes(t.cues[0]),
    })),
});

test('minChars: units already split keep their value (or the default); nothing split uses the setting', () => {
  expect(unitsMinChars(null, 7)).toBe(7);
  expect(unitsMinChars({ model: null, turns: [] }, 7)).toBe(7);
  expect(unitsMinChars(unitsFor({ 0: [0] }, [], 4), 7)).toBe(4);
  expect(unitsMinChars(unitsFor({ 0: [0] }), 7)).toBe(MIN_UNIT_CHARS);
});

test('nothing split: three turns (the trimmed cue splits 甲), no groups, units are the sentences', () => {
  const p = unitPlan(sc, null, 10);
  expect(p.turns.map((t) => [t.speaker, t.cues])).toEqual([
    ['mod', [0, 1]],
    ['c1', [2, 3, 4, 5]],
    ['c1', [7, 8]],
  ]);
  expect([p.complete, p.groups, p.asked, p.fallback]).toEqual([false, null, 3, 0]);
  expect(p.units.filter((u) => u.speaker !== 'trimmed').map((u) => u.cue)).toEqual([0, 1, 2, 3, 4, 5, 7, 8]);
});

test('some turns split: those turns use their units, the others their sentences; still not complete', () => {
  const p = unitPlan(sc, unitsFor({ 2: [2, 4] }), 10);
  expect(p.have.map(Boolean)).toEqual([false, true, false]);
  expect(p.complete).toBe(false);
  expect(p.units.filter((u) => u.speaker === 'c1').map((u) => u.cue)).toEqual([2, 4, 7, 8]);
});

test('every turn split: groups in order, and the units are the ones the analysis classifies', () => {
  const file = unitsFor({ 0: [0], 2: [2, 4], 7: [7] }, [7], 10);
  const p = unitPlan(sc, file, 3);
  expect([p.complete, p.groups, p.minChars, p.asked, p.fallback]).toEqual([true, [0, 2, 4, 7], 10, 3, 1]);
  expect(p.units).toEqual(buildSentences(cues, who, { version: 4, groups: [0, 2, 4, 7], minChars: 10 }));
});

test('a turn changed by the speakers step loses its units', () => {
  const file = unitsFor({ 0: [0], 2: [2, 4], 7: [7] });
  const moved = [...who];
  moved[2] = 'mod'; // 主持人多說了一句：主持人和甲的第一輪都變了
  const p = unitPlan({ cues, who: moved }, file, 10);
  expect(p.have.map(Boolean)).toEqual([false, false, true]);
  expect(p.groups).toBeNull();
});
