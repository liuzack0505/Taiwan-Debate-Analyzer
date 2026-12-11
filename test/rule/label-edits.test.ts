import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseEdits, trimEdit, withEdits } from '#lib/rule/label-edits.ts';
import type { Label } from '#lib/definition/type/unit.ts';

const label = (id: string, o: Partial<Label> = {}): Label => ({
  id,
  function: 'attack',
  functionConfidence: 0.9,
  functionProbs: {},
  topic: 'policy',
  topicConfidence: 0.9,
  target: 'c2',
  targetConfidence: 0.9,
  defenseType: 'not_defense',
  defenseConfidence: 0.9,
  ...o,
});

test('withEdits applies the corrected fields and leaves the rest and the original alone', () => {
  const a = label('s1');
  const labels = new Map([
    ['s1', a],
    ['s2', label('s2')],
  ]);
  const out = withEdits(labels, { s1: { target: 'c3', topic: 'character' } });
  assert.deepEqual([out.get('s1')!.target, out.get('s1')!.topic], ['c3', 'character']);
  assert.equal(out.get('s1')!.functionConfidence, 0.9);
  assert.equal(out.get('s2'), labels.get('s2')); // 沒改的句子是同一個物件
  assert.equal(a.target, 'c2'); // 原本的不動
  assert.equal(withEdits(labels, new Map([['s2', { topic: 'character' }]])).get('s2')!.topic, 'character'); // Map 也可以
  assert.equal(withEdits(labels, null).get('s1'), a);
});

test('trimEdit keeps only the fields that differ from the model', () => {
  const m = label('s1', {});
  assert.deepEqual(trimEdit({ target: 'c2', topic: 'character' }, m), { topic: 'character' });
  assert.equal(trimEdit({ target: 'c2' }, m), null);
  assert.equal(trimEdit({ topic: 'character' }, undefined), null);
});

test('parseEdits accepts known values and refuses everything else', () => {
  assert.deepEqual(
    parseEdits({
      s1: { topic: 'policy', target: 'c2', defenseType: 'denial' },
      s2: { target: 'none' },
      s3: { target: 'other_actor' },
      s4: {},
    }),
    {
      s1: { topic: 'policy', target: 'c2', defenseType: 'denial' },
      s2: { target: 'none' },
      s3: { target: 'other_actor' },
    },
  );
  for (const bad of [
    null,
    [],
    'x',
    { s1: { topic: 'weather' } },
    { s1: { defenseType: 'lie' } },
    { s1: { target: 'zz' } },
    { s1: { function: 'attack' } },
    { s1: 3 },
    { '': { topic: 'policy' } },
  ])
    assert.equal(parseEdits(bad), null);
});

test('parseEdits refuses a field it does not know, such as the removed evidence field', () => {
  assert.equal(parseEdits({ s1: { topic: 'character', hasEvidence: true } }), null);
  assert.equal(parseEdits({ s2: { isPromise: false } }), null);
});

test('parseEdits refuses a judgment of a question for a candidate', () => {
  for (const bad of [
    { 's3:c2': { answered: 'none' } },
    { 's3:c2': { nonReply: 'political_point' } },
    { 's3:c2': { topic: 'policy' } },
    { s1: { answered: 'none' } },
    { s1: { nonReply: 'decline' } },
  ])
    assert.equal(parseEdits(bad), null, JSON.stringify(bad));
});

test('parseEdits refuses the corrections of the exchange structure: speech act, parent, reaction kind, points and point titles', () => {
  for (const bad of [
    { s1: { speechAct: 'question' } },
    { s1: { repliesTo: 's0' } },
    { s1: { repliesTo: 'none' } },
    { s1: { followUp: 'challenges' } },
    { s1: { reaction: 'challenges' } },
    { s3: { points: ['p1'] } },
    { s3: { points: [] } },
    { p2: { title: '新標題' } },
  ])
    assert.equal(parseEdits(bad), null, JSON.stringify(bad));
});
