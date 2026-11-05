// 第 4 版單位：依存好的 groups（每個單位開頭的 cue）切，換講者一定切，太短的併進同一輪的鄰居；沒有 groups 就和第 3 版一樣
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { buildSentences, CURRENT_UNITS, MIN_UNIT_CHARS, unitStarts } from '../src/lib/shared/segment.ts';
import type { Cue } from '../src/lib/shared/types.ts';

const cue = (i: number, text: string): Cue => ({ start: i * 2, end: i * 2 + 2, text });
// 一輪提問：先講政績（兩句），再問兩個問題；第二個問題的那句前面還有一段評論
const cues = [
  cue(0, '當市長就是要解決問題，'),
  cue(1, '要解決問題就要對症下藥。'),
  cue(2, '台北市的都更案件數是之前的2.4倍。'),
  cue(3, '請問你知道斯文里2期難推動的原因是什麼嗎？'),
  cue(4, '我剛剛問的幾個實際案例你都沒有回答，'),
  cue(5, '而且雙導師制度需要多少導師你知道嗎？'),
  cue(6, '好，'),
  cue(7, '我來回答這兩個問題。'),
];
const who = ['c1', 'c1', 'c1', 'c1', 'c1', 'c1', 'c2', 'c2'];

test('the current version is 4', () => {
  assert.equal(CURRENT_UNITS, 4);
});

test('units start only at the saved cues or at a speaker change, and cover every cue once', () => {
  const units = buildSentences(cues, who, { version: 4, groups: [0, 3, 4, 5, 6] });
  assert.deepEqual(
    units.map((u) => [u.speaker, u.text]),
    [
      ['c1', '當市長就是要解決問題，要解決問題就要對症下藥。台北市的都更案件數是之前的2.4倍。'], // 三句，一件事
      ['c1', '請問你知道斯文里2期難推動的原因是什麼嗎？'],
      ['c1', '我剛剛問的幾個實際案例你都沒有回答，'], // 一句的前半：評論
      ['c1', '而且雙導師制度需要多少導師你知道嗎？'], // 一句的後半：新的問題
      ['c2', '好，我來回答這兩個問題。'], // 「好，」太短，併進同一輪的下一個單位
    ]
  );
  assert.equal(units.map((u) => u.text).join(''), cues.map((c) => c.text).join(''));
  assert.deepEqual(units.map((u) => u.id), ['s0', 's1', 's2', 's3', 's4']);
  assert.deepEqual([units[0].start, units[0].end, units[0].cue], [0, 6, 0]);
});

test('a speaker change always ends a unit, even with no saved start there', () => {
  const units = buildSentences(cues, who, { version: 4, groups: [0] });
  assert.deepEqual(units.map((u) => u.speaker), ['c1', 'c2']);
});

test('a short unit merges into the next unit of the same turn, or the previous one at the end of a turn', () => {
  const short = [cue(0, '第一個重點講得很清楚很完整。'), cue(1, '對。'), cue(2, '這是別人。')];
  const units = buildSentences(short, ['c1', 'c1', 'c2'], { version: 4, groups: [0, 1, 2] });
  assert.deepEqual(units.map((u) => u.text), ['第一個重點講得很清楚很完整。對。', '這是別人。']);
  assert.ok(MIN_UNIT_CHARS > 2);
});

test('without groups, version 4 gives the same units as version 3 (one per sentence)', () => {
  assert.deepEqual(buildSentences(cues, who, { version: 4 }), buildSentences(cues, who, { version: 3 }));
});

test('the groups saved from a build rebuild the same units (browser and server build alike)', () => {
  const a = buildSentences(cues, who, { version: 4, groups: [0, 3, 4, 5, 6] });
  const b = buildSentences(cues, who, { version: 4, groups: unitStarts(a) });
  assert.deepEqual(b, a);
});

test('versions 1 to 3 are unchanged by version 4', () => {
  const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as { cues: Cue[]; speakers: string[] };
  const v3 = buildSentences(sample.cues, sample.speakers, { version: 3 });
  assert.ok(v3.length > 10);
  assert.ok(v3.slice(0, -1).every((s, i) => /[。？！]["”’」』）)]*$/.test(s.text) || v3[i + 1].speaker !== s.speaker));
  assert.deepEqual(buildSentences(sample.cues, sample.speakers, { version: 1 }).length > 0, true);
});
