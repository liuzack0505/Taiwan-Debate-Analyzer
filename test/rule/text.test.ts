// 文字的小工具：前幾個字、標出來的範圍
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { markSpans, preview } from '#lib/rule/text.ts';

test('preview keeps the first words', () => {
  assert.equal(preview('短的'), '短的');
  assert.equal(
    preview('一二三四五六七八九十一二三四五六七八九十多出來', 20),
    '一二三四五六七八九十一二三四五六七八九十…',
  );
});

test('marked spans: the text in pieces, marked or not; spans can overlap, be out of order or reach outside the text', () => {
  assert.deepEqual(
    markSpans('一二三四五六', [
      [4, 9],
      [1, 2],
      [1, 3],
      [3, 3],
      [-2, 0],
    ]),
    [
      { text: '一', on: false },
      { text: '二三', on: true },
      { text: '四', on: false },
      { text: '五六', on: true },
    ],
  );
  assert.deepEqual(
    markSpans('一二三', [
      [0, 2],
      [2, 3],
    ]),
    [{ text: '一二三', on: true }],
  ); // 相連的併成一段
  assert.deepEqual(markSpans('一二三', [[0, 1]]), [
    { text: '一', on: true },
    { text: '二三', on: false },
  ]);
  assert.deepEqual(markSpans('一二三', []), [{ text: '一二三', on: false }]);
  assert.deepEqual(markSpans('', [[0, 5]]), [{ text: '', on: false }]);
});
