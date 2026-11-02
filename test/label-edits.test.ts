import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseEdits, trimEdit, withEdits } from '../src/lib/shared/label-edits.ts';
import type { Label } from '../src/lib/shared/types.ts';

const label = (id: string, o: Partial<Label> = {}): Label => ({ id, function: 'attack', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'c2', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, hasEvidence: 0.2, isPromise: 0, ...o });

test('withEdits applies the corrected fields and leaves the rest and the original alone', () => {
  const a = label('s1');
  const labels = new Map([['s1', a], ['s2', label('s2')]]);
  const out = withEdits(labels, { s1: { target: 'c3', hasEvidence: true, topic: 'character' } });
  assert.deepEqual([out.get('s1')!.target, out.get('s1')!.hasEvidence, out.get('s1')!.topic], ['c3', 1, 'character']);
  assert.equal(out.get('s1')!.functionConfidence, 0.9);
  assert.equal(out.get('s2'), labels.get('s2')); // 沒改的句子是同一個物件
  assert.equal(a.target, 'c2'); // 原本的不動
  assert.equal(withEdits(labels, new Map([['s2', { hasEvidence: false }]])).get('s2')!.hasEvidence, 0); // Map 也可以
  assert.equal(withEdits(labels, null).get('s1'), a);
});

test('trimEdit keeps only the fields that differ from the model', () => {
  const m = label('s1', { hasEvidence: 0.9 });
  assert.deepEqual(trimEdit({ target: 'c2', topic: 'character', hasEvidence: true }, m), { topic: 'character' });
  assert.equal(trimEdit({ target: 'c2', hasEvidence: true }, m), null);
  assert.deepEqual(trimEdit({ hasEvidence: false }, m), { hasEvidence: false });
  assert.equal(trimEdit({ topic: 'character' }, undefined), null);
});

test('parseEdits accepts known values and refuses everything else', () => {
  assert.deepEqual(parseEdits({ s1: { topic: 'policy', target: 'c2', defenseType: 'denial', hasEvidence: true }, s2: { target: 'none' }, s3: { target: 'other_actor' }, s4: {} }), { s1: { topic: 'policy', target: 'c2', defenseType: 'denial', hasEvidence: true }, s2: { target: 'none' }, s3: { target: 'other_actor' } });
  for (const bad of [null, [], 'x', { s1: { topic: 'weather' } }, { s1: { defenseType: 'lie' } }, { s1: { target: 'zz' } }, { s1: { hasEvidence: 1 } }, { s1: { function: 'attack' } }, { s1: 3 }, { '': { topic: 'policy' } }]) assert.equal(parseEdits(bad), null);
});
