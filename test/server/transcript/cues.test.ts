import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cuesFromChars, toTraditional } from '#lib/server/transcript/cues.ts';

// 把「文字（含標點）」做成 chars：每個字 0.1 秒，從 t0 開始
function charsOf(text: string, t0 = 0) {
  const out: { ch: string; start: number; end: number; mark: string }[] = [];
  let t = t0;
  for (const ch of text) {
    if ('，。？！、；：'.includes(ch)) out[out.length - 1].mark += ch;
    else {
      out.push({ ch, start: t, end: t + 0.1, mark: '' });
      t += 0.1;
    }
  }
  return out;
}

test('toTraditional converts Simplified Chinese to Traditional and leaves Traditional text alone', () => {
  assert.equal(toTraditional('我们将会失去所有的一切'), '我們將會失去所有的一切');
  assert.equal(toTraditional('台积电的张忠谋'), '臺積電的張忠謀', 'Taiwan standard writing, like the human transcript');
  assert.equal(toTraditional('台湾的发展'), '臺灣的發展');
  assert.equal(toTraditional('獨裁和惡霸，2024 NCC。'), '獨裁和惡霸，2024 NCC。');
  assert.equal(toTraditional(''), '');
});

test('cuesFromChars cuts after every punctuation mark and keeps the mark in the cue text', () => {
  const cues = cuesFromChars(charsOf('獨裁和阿爸的經營底下，不僅弊病叢生，也是弊案不斷。'));
  assert.deepEqual(
    cues.map((c) => c.text),
    ['獨裁和阿爸的經營底下，', '不僅弊病叢生，', '也是弊案不斷。'],
  );
  // 每個 cue 的時間取自它自己的字：第一個 cue 有 10 個字
  assert.ok(Math.abs(cues[0].start - 0) < 1e-9 && Math.abs(cues[0].end - 1.0) < 1e-9);
  assert.ok(Math.abs(cues[1].start - 1.0) < 1e-9 && Math.abs(cues[1].end - 1.6) < 1e-9);
  assert.ok(Math.abs(cues[2].start - 1.6) < 1e-9 && Math.abs(cues[2].end - 2.2) < 1e-9);
});

test('cuesFromChars cuts at every kind of mark, keeps a text without marks as one cue, and ignores nothing', () => {
  assert.deepEqual(
    cuesFromChars(charsOf('好、壞；對？錯！完。')).map((c) => c.text),
    ['好、', '壞；', '對？', '錯！', '完。'],
  );
  assert.deepEqual(
    cuesFromChars(charsOf('沒有標點的一句話')).map((c) => c.text),
    ['沒有標點的一句話'],
  );
  assert.deepEqual(cuesFromChars([]), []);
});

test('a cue that spans a chunk boundary without a mark is closed at the boundary, with no mark added', () => {
  const first = charsOf('我們今天來談', 0);
  const second = charsOf('預算的問題。', 120);
  const chars = [...first, ...second];
  const breaks = new Set([first.length - 1]);
  const cues = cuesFromChars(chars, { breaks });
  assert.deepEqual(
    cues.map((c) => c.text),
    ['我們今天來談', '預算的問題。'],
  );
  assert.ok(Math.abs(cues[0].end - 0.6) < 1e-9, 'first cue ends at its own last character');
  assert.equal(cues[1].start, 120);
  // 沒有 breaks 時同一段文字是一個 cue（跨過兩塊）
  assert.equal(cuesFromChars(chars).length, 1);
});

test('cue times stay on their cues when the conversion changes the text length', () => {
  const chars = charsOf('内存条，很便宜。', 5);
  const cues = cuesFromChars(chars, { convert: (t) => t.replace('内存条', '記憶體模組') });
  assert.deepEqual(
    cues.map((c) => c.text),
    ['記憶體模組，', '很便宜。'],
  );
  assert.ok(Math.abs(cues[0].start - 5) < 1e-9 && Math.abs(cues[0].end - 5.3) < 1e-9);
  assert.ok(Math.abs(cues[1].start - 5.3) < 1e-9 && Math.abs(cues[1].end - 5.6) < 1e-9);
});

test('cuesFromChars with the Traditional conversion gives Traditional cues with their own times', () => {
  const cues = cuesFromChars(charsOf('我们将会失去所有的一切。'), { convert: toTraditional });
  assert.deepEqual(
    cues.map((c) => c.text),
    ['我們將會失去所有的一切。'],
  );
  assert.ok(Math.abs(cues[0].end - 1.1) < 1e-9);
});

test('cues are ordered and a cue never ends after the next one starts', () => {
  // 第二個 cue 的第一個字比第一個 cue 的最後一個字早開始（辨識的時間有重疊）
  const chars = [
    { ch: '甲', start: 0, end: 2, mark: '，' },
    { ch: '乙', start: 1, end: 1.5, mark: '。' },
  ];
  const cues = cuesFromChars(chars);
  assert.equal(cues[0].end, 1);
  assert.ok(cues[0].end <= cues[1].start);
  assert.ok(cues.every((c) => c.end >= c.start));
});
