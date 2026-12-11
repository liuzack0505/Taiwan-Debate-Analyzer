// 滑鼠停在單位上的卡片（本機網站）：模型的分類和信心、使用者改過的值、複查模型改過的欄位
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { unitCard } from '#lib/web/shared/utils/analysis-view.ts';

test('unitCard: the classification of the model with its confidences, and the values the user changed', () => {
  const l = {
    id: 'u1',
    function: 'attack',
    functionConfidence: 0.92,
    functionProbs: {},
    topic: 'policy',
    topicConfidence: 0.81,
    target: 'c2',
    targetConfidence: 0.7,
    defenseType: 'none',
    defenseConfidence: 0.9,
  };
  const labels = new Map([['u1', l]]);
  const none = new Map();
  assert.equal(unitCard('mod', { labels, overrides: none, edits: none }), null); // 沒有分類（主持人）
  assert.deepEqual(unitCard('u1', { labels, overrides: none, edits: none }), {
    fn: { value: 'attack', model: 'attack', conf: 0.92, changed: false },
    topic: { value: 'policy', model: 'policy', conf: 0.81, changed: false },
  });
  const c = unitCard('u1', {
    labels,
    overrides: new Map([['u1', 'defense']]),
    edits: new Map([['u1', { topic: 'character' }]]),
  })!;
  assert.deepEqual(c.fn, { value: 'defense', model: 'attack', conf: 0.92, changed: true });
  assert.deepEqual(c.topic, { value: 'character', model: 'policy', conf: 0.81, changed: true });
  // 改回和模型一樣：不算改過
  assert.equal(unitCard('u1', { labels, overrides: new Map([['u1', 'attack']]), edits: none })!.fn.changed, false);
});

test('unitCard: a field that the recheck model changed shows the answer of Jev; the same answer shows nothing', () => {
  const l = {
    id: 'u1',
    function: 'attack',
    functionConfidence: 0.42,
    functionProbs: {},
    topic: 'policy',
    topicConfidence: 0.81,
    target: 'c2',
    targetConfidence: 0.7,
    defenseType: 'none',
    defenseConfidence: 0.9,
    recheck: { function: 'defense', topic: 'policy' },
  };
  const c = unitCard('u1', { labels: new Map([['u1', l]]), overrides: new Map(), edits: new Map() })!;
  assert.deepEqual(c.fn, { value: 'attack', model: 'attack', conf: 0.42, changed: false, jev: 'defense' });
  assert.equal(c.topic.jev, undefined);
});
