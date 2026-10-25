import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findCueIndex } from '../public/segment.js';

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
