import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Sentence } from '#lib/definition/type/unit.ts';
import { buildSentences, CURRENT_UNITS, MIN_UNIT_CHARS } from '#lib/rule/segment.ts';

// texts：每個 cue 的文字；speakers：每個 cue 的講者（預設都是 c1）
const build = (texts: string[], speakers: string[] = texts.map(() => 'c1')) =>
  buildSentences(
    texts.map((text, i) => ({ text, start: i, end: i + 1 })),
    speakers,
    { version: 3 },
  );
const textsOf = (units: Sentence[]) => units.map((u) => u.text);

test('version 3 is now the starting sentences of version 4, and the minimum length is 10 characters', () => {
  assert.equal(CURRENT_UNITS, 4);
  assert.equal(MIN_UNIT_CHARS, 10);
});

test('two sentences: the cues up to the period are one unit, the next sentence is another', () => {
  const u = build([
    '獨裁和阿爸的經營底下，',
    '不僅弊病叢生，',
    '也是弊案不斷。',
    '現在綠色執政可以說是貪腐無能的暴政。',
  ]);
  assert.deepEqual(textsOf(u), [
    '獨裁和阿爸的經營底下，不僅弊病叢生，也是弊案不斷。',
    '現在綠色執政可以說是貪腐無能的暴政。',
  ]);
  assert.deepEqual(
    u.map((s) => [s.id, s.idx, s.cue, s.start, s.end]),
    [
      ['s0', 0, 0, 0, 3],
      ['s1', 1, 3, 3, 4],
    ],
  );
});

test('a long sentence with commas is one unit, whatever its length', () => {
  const clauses = Array.from({ length: 12 }, (_, i) => `這是第${i + 1}個很長很長的子句內容，`);
  const u = build([...clauses.slice(0, -1), clauses.at(-1)!.replace('，', '。')]);
  assert.equal(u.length, 1);
  assert.ok(u[0].text.length > 120);
});

test('question and exclamation marks end a unit too; a closing quote after the mark is allowed', () => {
  assert.deepEqual(
    textsOf(
      build([
        '你有說過這句話給選民聽嗎？',
        '我覺得這樣對大家非常不公平！',
        '他說「我們一起努力把事情做好。」',
        '接下來是下一句比較長的話。',
      ]),
    ),
    [
      '你有說過這句話給選民聽嗎？',
      '我覺得這樣對大家非常不公平！',
      '他說「我們一起努力把事情做好。」',
      '接下來是下一句比較長的話。',
    ],
  );
});

test('weak marks never end a unit', () => {
  assert.equal(build(['第一個項目、', '第二個項目；', '第三個項目：', '第四個項目了，', '最後一句。']).length, 1);
});

test('a speaker change ends the unit even without a sentence mark', () => {
  const u = build(['我先說到這裡，', '請你接著說，', '好的謝謝主持人。'], ['c1', 'c2', 'c2']);
  assert.deepEqual(
    u.map((s) => [s.speaker, s.text]),
    [
      ['c1', '我先說到這裡，'],
      ['c2', '請你接著說，好的謝謝主持人。'],
    ],
  );
});

test('the transcript may end without a mark: the remaining cues are the last unit', () => {
  const u = build(['第一句話已經說完而且夠長了。', '最後一段沒有標點的文字', '一直到結尾']);
  assert.deepEqual(textsOf(u), ['第一句話已經說完而且夠長了。', '最後一段沒有標點的文字一直到結尾']);
});

test('every cue text appears in exactly one unit, in order', () => {
  const texts = [
    '甲甲甲甲甲甲甲甲甲甲，',
    '乙乙乙乙乙乙乙乙乙乙。',
    '丙丙丙丙丙丙丙丙丙丙？',
    '丁丁丁丁丁丁丁丁丁丁丁',
    '',
    '戊戊戊戊戊戊戊戊戊戊。',
  ];
  assert.equal(textsOf(build(texts)).join(''), texts.join(''));
});

test('a short unit is merged into the next unit of the same speaker', () => {
  const u = build(['對。', '我們來看一下去年的預算。']);
  assert.deepEqual(textsOf(u), ['對。我們來看一下去年的預算。']);
  assert.equal(u[0].cue, 0);
  assert.deepEqual([u[0].start, u[0].end], [0, 2]);
});

test('several short units in a row are merged into the following long one', () => {
  assert.deepEqual(textsOf(build(['好。', '對。', '沒錯。', '那我們繼續討論下一個問題。'])), [
    '好。對。沒錯。那我們繼續討論下一個問題。',
  ]);
});

test('a short unit at the end of a turn is merged into the previous unit of the same speaker', () => {
  const u = build(['我們今天要討論的是明年度的預算案。', '謝謝。', '下一位請說。'], ['c1', 'c1', 'c2']);
  assert.deepEqual(
    u.map((s) => [s.speaker, s.text]),
    [
      ['c1', '我們今天要討論的是明年度的預算案。謝謝。'],
      ['c2', '下一位請說。'],
    ],
  );
});

test('a short unit alone in a turn between two other speakers stays a unit of its own', () => {
  const u = build(['我們今天要討論的是明年度的預算案。', '好。', '那我們就開始吧，請第二位發言。'], ['c1', 'c2', 'c3']);
  assert.deepEqual(
    u.map((s) => [s.speaker, s.text]),
    [
      ['c1', '我們今天要討論的是明年度的預算案。'],
      ['c2', '好。'],
      ['c3', '那我們就開始吧，請第二位發言。'],
    ],
  );
});

test('short units are never merged across a speaker change', () => {
  const u = build(['對。', '我們來看一下去年的預算。'], ['c1', 'c2']);
  assert.deepEqual(
    u.map((s) => s.speaker),
    ['c1', 'c2'],
  );
});

test('the minimum counts characters without marks: 9 characters merge, 10 stay', () => {
  const nine = '一二三四五六七八九。';
  const ten = '一二三四五六七八九十。';
  assert.deepEqual(textsOf(build([nine, '後面是一句比較長的話啊啊啊。'])), [nine + '後面是一句比較長的話啊啊啊。']);
  assert.deepEqual(textsOf(build([ten, '後面是一句比較長的話啊啊啊。'])), [ten, '後面是一句比較長的話啊啊啊。']);
  assert.ok(MIN_UNIT_CHARS === 10);
});

test('trimmed stretches stay units of their own speaker', () => {
  const u = build(['廣告時間到了請大家稍候片刻。', '歡迎回來我們繼續進行今天的節目。'], ['trimmed', 'c1']);
  assert.deepEqual(
    u.map((s) => s.speaker),
    ['trimmed', 'c1'],
  );
});

test('English words keep a space between them when cues are joined', () => {
  assert.deepEqual(textsOf(build(['我們看', 'NCC', 'Open Data 的資料很重要，', '對不對。'])), [
    '我們看NCC Open Data 的資料很重要，對不對。',
  ]);
});
