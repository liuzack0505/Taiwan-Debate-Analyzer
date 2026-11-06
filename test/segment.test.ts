import assert from 'node:assert/strict';
import { test } from 'vitest';
import { findCueIndex } from '../src/lib/shared/segment.ts';

const cues = [
  { start: 1, end: 3 },
  { start: 3, end: 4 },
  { start: 10, end: 12 },
];

test('findCueIndex', () => {
  assert.equal(findCueIndex([], 5), -1);
  assert.equal(findCueIndex(cues, 0.5), -1);
  assert.equal(findCueIndex(cues, 1), 0);
  assert.equal(findCueIndex(cues, 3), 1);
  assert.equal(findCueIndex(cues, 7), 1); // 兩段之間的空檔：維持前一段
  assert.equal(findCueIndex(cues, 10), 2);
  assert.equal(findCueIndex(cues, 999), 2);
});

// ---- 第 2 版斷句（Jev 句尾機率）----
import type { Mark, Sentence } from '../src/lib/shared/types.ts';
import { buildSentences as bs, END_P, UNIT_CAP, UNIT_MIN, CURRENT_UNITS } from '../src/lib/shared/segment.ts';

const mk = (texts: string[]) => texts.map((text, i) => ({ text, start: i * 2, end: i * 2 + 2 }));
const ids = (u: Sentence[]) => u.map((s) => s.text);

test('units v2: a cut needs the probability and at least UNIT_MIN characters', () => {
  assert.equal(END_P, 0.7);
  assert.equal(UNIT_MIN, 40);
  const cues = mk(['甲'.repeat(20), '乙'.repeat(20), '丙'.repeat(20), '丁'.repeat(10)]);
  const sp = ['a', 'a', 'a', 'a'];
  // 第 1 個 cue 機率 0.9 但只有 20 字 → 不切；第 2 個累積 40 字且 0.8 → 切；後面 0.3、0.1 → 不切
  const u = bs(cues, sp, { version: 2, ends: [0.9, 0.8, 0.3, 0.1] });
  assert.deepEqual(ids(u), ['甲'.repeat(20) + '乙'.repeat(20), '丙'.repeat(20) + '丁'.repeat(10)]);
});

test('units v2: no cut below the probability, ids sequential, start/end/cue from first and last cue', () => {
  const short = mk(['甲'.repeat(15), '乙'.repeat(15), '丙'.repeat(15)]);
  const u = bs(short, ['a', 'a', 'a'], { version: 2, ends: [0.3, 0.69, 0.2] });
  assert.equal(u.length, 1);
  assert.deepEqual([u[0].id, u[0].idx, u[0].cue, u[0].start, u[0].end], ['s0', 0, 0, 0, 6]);
  const long = mk(['甲'.repeat(25), '乙'.repeat(25), '丙'.repeat(15)]);
  const v = bs(long, ['a', 'a', 'a'], { version: 2, ends: [0.1, 0.95, 0.2] });
  assert.deepEqual(v.map((x) => [x.id, x.cue, x.start, x.end]), [['s0', 0, 0, 4], ['s1', 2, 4, 6]]);
});

test('units v2: a speaker change always cuts, even on a short unit', () => {
  const cues = mk(['大家好', '各位鄉親大家好', '謝謝主持人']);
  const u = bs(cues, ['mod', 'c1', 'c1'], { version: 2, ends: [0, 0, 0] });
  assert.deepEqual(u.map((s) => s.speaker), ['mod', 'c1']);
  assert.deepEqual(ids(u), ['大家好', '各位鄉親大家好謝謝主持人']);
});

test('units v2: at the cap the unit is cut at the best earlier cue, rest goes on', () => {
  const chunk = '一二三四五六七八九十'; // 10 字
  const cues = mk(new Array(8).fill(chunk));
  // 沒有任何 cue 達到 0.7；累積到 70 字（第 7 個）時，在「已 ≥40 字」的 cue（第 4、5、6 個）裡挑機率最高：第 4 個(0.3)
  const ends = [0.1, 0.4, 0.45, 0.3, 0.2, 0.1, 0.1, 0.1];
  const u = bs(cues, new Array(8).fill('a'), { version: 2, ends });
  assert.equal(UNIT_CAP, 70);
  assert.equal(u[0].text.length, 40);
  assert.equal(u[0].cue, 0);
  assert.equal(u[1].cue, 4);
  assert.equal(u.map((x) => x.text).join(''), chunk.repeat(8));
  assert.ok(u.every((x) => x.text.length <= UNIT_CAP));
});

test('units v2: every cue text appears exactly once and the probabilities must match the cues', () => {
  const cues = mk(['甲甲甲甲甲甲', '', '乙乙乙乙乙乙', '丙丙丙丙丙丙丙丙丙丙丙丙']);
  const u = bs(cues, ['a', 'a', 'b', 'b'], { version: 2, ends: [0, 0, 0, 1] });
  assert.equal(u.map((s) => s.text).join(''), cues.map((c) => c.text).join(''));
  assert.throws(() => bs(cues, ['a', 'a', 'b', 'b'], { version: 2, ends: [0, 0] }), /筆數/);
});

test('units v1 is untouched: default and version 1 give the same sentences', () => {
  const cues = mk(['大家好。我是一號。', '今天來談交通', '很高興。']);
  const sp = ['a', 'a', 'a'];
  assert.deepEqual(bs(cues, sp), bs(cues, sp, { version: 1 }));
  assert.deepEqual(ids(bs(cues, sp)), ['大家好。', '我是一號。', '今天來談交通很高興。']);
});

test('units v2: marks give a display text with each mark after its cue and never change text, ids or boundaries', () => {
  const cues = mk(['甲'.repeat(15), '乙'.repeat(30), '丙'.repeat(10), '丁'.repeat(30)]);
  const ends = [0.1, 0.9, 0.2, 0.9];
  const marks = ['', '，', '', '？'];
  const plain = bs(cues, new Array(4).fill('a'), { version: 2, ends });
  const shown = bs(cues, new Array(4).fill('a'), { version: 2, ends, marks });
  assert.equal(plain.length, 2);
  assert.deepEqual(shown.map((x) => [x.id, x.text, x.start, x.end, x.cue]), plain.map((x) => [x.id, x.text, x.start, x.end, x.cue]));
  assert.equal(plain[0].display, undefined);
  assert.equal(shown[0].display, '甲'.repeat(15) + '乙'.repeat(30) + '，');
  assert.equal(shown[1].display, '丙'.repeat(10) + '丁'.repeat(30) + '？');
});

// ---- 換人點（只看換人點的操作）----
import { placeTurnPoint, removeTurnPoint, tidyMarks, speakersFromMarks as spOf } from '../src/lib/shared/segment.ts';

const runs = (marks: Mark[], n: number) => {
  const sp = spOf(marks, n);
  const out: { s: string; a: number; b: number }[] = [];
  sp.forEach((x, i) => {
    const label = x === 'mod' ? 'H' : x;
    if (out.at(-1)?.s === label) out.at(-1)!.b = i;
    else out.push({ s: label, a: i, b: i });
  });
  return out.map((t) => `${t.s} ${t.a}-${t.b}`).join(' | ');
};
const turns3 = [{ cue: 100, speaker: 'X' }, { cue: 200, speaker: 'mod' }]; // H 0-99 | X 100-199 | H 200-299

test('turn point: a new point keeps the lines before it and gives the speaker the lines until the next point', () => {
  assert.equal(runs(placeTurnPoint([], 50, 7, 'X'), 50), 'H 0-6 | X 7-49');
  assert.equal(runs(placeTurnPoint(turns3, 300, 150, 'Y'), 300), 'H 0-99 | X 100-149 | Y 150-199 | H 200-299');
  assert.equal(runs(placeTurnPoint(turns3, 300, 90, 'X'), 300), 'H 0-89 | X 90-199 | H 200-299'); // 前一段維持主持人到 89
  assert.equal(runs(placeTurnPoint(turns3, 300, 210, 'X'), 300), 'H 0-99 | X 100-199 | H 200-209 | X 210-299'); // 前面的 200-209 還是主持人
});

test('turn point: changing the speaker of an existing point changes the whole turn; the same speaker changes nothing', () => {
  assert.equal(runs(placeTurnPoint(turns3, 300, 100, 'Y'), 300), 'H 0-99 | Y 100-199 | H 200-299');
  assert.equal(placeTurnPoint(turns3, 300, 100, 'X'), turns3);
  assert.equal(placeTurnPoint(turns3, 300, 150, 'X'), turns3);
  // 改成和前一段一樣的講者：這個點沒有意義，兩段併成一段
  assert.equal(runs(placeTurnPoint(turns3, 300, 100, 'mod'), 300), 'H 0-299');
});

test('turn point: removing a point merges its turn into the previous one; the input is not changed', () => {
  const frozen = JSON.stringify(turns3);
  assert.equal(runs(removeTurnPoint(turns3, 100), 300), 'H 0-299');
  assert.equal(runs(removeTurnPoint(turns3, 200), 300), 'H 0-99 | X 100-299');
  assert.equal(JSON.stringify(turns3), frozen);
  assert.deepEqual(removeTurnPoint(turns3, 5), turns3);
});

test('turn point: skip works like a speaker, a replaced point loses its suggested flag, tidyMarks drops pointless points', () => {
  const sug = [{ cue: 100, speaker: 'X', suggested: true }];
  assert.deepEqual(placeTurnPoint(sug, 300, 100, 'skip'), [{ cue: 100, speaker: 'skip' }]);
  assert.deepEqual(placeTurnPoint(sug, 300, 150, 'Y'), [{ cue: 100, speaker: 'X', suggested: true }, { cue: 150, speaker: 'Y' }]);
  assert.deepEqual(tidyMarks([{ cue: 9, speaker: 'X' }, { cue: 3, speaker: 'mod' }, { cue: 5, speaker: 'X' }]), [{ cue: 5, speaker: 'X' }]);
});

import { moveTurnPoint, turnPointRange } from '../src/lib/shared/segment.ts';
test('moveTurnPoint: moves a turn point between its neighbors, keeps the speaker, and ignores anything outside that range', () => {
  const m = [{ cue: 100, speaker: 'X', suggested: true }, { cue: 200, speaker: 'mod' }]; // H 0-99 | X 100-199 | H 200-299
  assert.deepEqual(turnPointRange(m, 300, 100), { lo: 0, hi: 200 });
  assert.deepEqual(turnPointRange(m, 300, 200), { lo: 100, hi: 300 });
  assert.equal(turnPointRange(m, 300, 5), null);
  assert.equal(runs(moveTurnPoint(m, 300, 100, 90), 300), 'H 0-89 | X 90-199 | H 200-299');
  assert.equal(runs(moveTurnPoint(m, 300, 100, 150), 300), 'H 0-149 | X 150-199 | H 200-299');
  assert.deepEqual(moveTurnPoint(m, 300, 100, 150)[0], { cue: 150, speaker: 'X' }); // 建議的旗標拿掉
  assert.equal(runs(moveTurnPoint(m, 300, 200, 299), 300), 'H 0-99 | X 100-298 | H 299-299');
  // 不能越過前後的換人點、不能移到原位、不能移到第 0 句、不是換人點的位置不能移
  for (const [from, to] of [[100, 0], [100, 200], [100, 250], [200, 100], [200, 50], [100, 100], [150, 160], [200, 300]]) assert.equal(moveTurnPoint(m, 300, from, to), m, `${from}->${to}`);
  assert.equal(moveTurnPoint([{ cue: 0, speaker: 'X' }, { cue: 50, speaker: 'mod' }], 100, 0, 10).length, 2); // 第 0 句的點是「一開始是誰」，不能移
});

test('an unknown suggested mark stays until the user chooses a speaker, also when it is moved or follows another unknown one', () => {
  const unk = (cue: number) => ({ cue, speaker: 'other', suggested: true, unknown: true });
  const marks = [{ cue: 2, speaker: 'c1' }, unk(5), unk(8)];
  // 兩個不知道是誰的點都留著（不算重複）
  assert.deepEqual(tidyMarks(marks), marks);
  // 選「其他」也算選好了：旗標拿掉
  assert.deepEqual(placeTurnPoint(marks, 20, 5, 'other'), [{ cue: 2, speaker: 'c1' }, { cue: 5, speaker: 'other' }, unk(8)]);
  // 選候選人
  assert.deepEqual(placeTurnPoint(marks, 20, 8, 'c2'), [{ cue: 2, speaker: 'c1' }, unk(5), { cue: 8, speaker: 'c2' }]);
  // 移動：還是要選講者
  assert.deepEqual(moveTurnPoint(marks, 20, 5, 6), [{ cue: 2, speaker: 'c1' }, unk(6), unk(8)]);
});
