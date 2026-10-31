import assert from 'node:assert/strict';
import { test } from 'vitest';
import { policyInputs, staleCandidates } from '../src/lib/shared/policy.ts';
import type { Label, Sentence, SummaryFile } from '../src/lib/shared/types.ts';

const sent = (idx: number, speaker: string, text = `第${idx}句`): Sentence => ({ id: `s${idx}`, idx, speaker, start: idx * 10, end: idx * 10 + 5, text, cue: idx });
const label = (fn: string, topic: string, extra: Partial<Label> = {}): Label => ({
  id: '', function: fn, functionConfidence: 0.9, functionProbs: {}, topic, topicConfidence: 0.9, target: 'none', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, hasEvidence: 0, isPromise: 0, ...extra,
});
const cands = [{ id: 'c1' }, { id: 'c2' }];
const sentences = [sent(0, 'c1'), sent(1, 'c1'), sent(2, 'c2'), sent(3, 'c1'), sent(4, 'c1'), sent(5, 'mod'), sent(6, 'c1'), sent(7, 'c1')];
const labels = new Map<string, Label>([
  ['s0', label('acclaim', 'policy', { isPromise: 0.8 })],
  ['s1', label('defense', 'policy', { hasEvidence: 0.6 })],
  ['s2', label('acclaim', 'policy')],
  ['s3', label('attack', 'policy')], // 攻擊別人：不送
  ['s4', label('acclaim', 'character')], // 人格：不送
  ['s5', label('acclaim', 'policy')], // 主持人：不是候選人
  ['s6', label('other', 'policy')],
  // s7 沒有標記
]);

test('policyInputs: own acclaim and defense sentences about policy, in transcript order', () => {
  const r = policyInputs({ sentences, labels, overrides: new Map(), candidates: cands });
  assert.deepEqual(r.map((c) => [c.id, c.inputs.map((i) => i.id)]), [['c1', ['s0', 's1']], ['c2', ['s2']]]);
  assert.deepEqual(r[0].inputs[0], { id: 's0', time: 0, text: '第0句', promise: true, evidence: false });
  assert.deepEqual([r[0].inputs[1].promise, r[0].inputs[1].evidence], [false, true]);
});

test('policyInputs: a manual category fix moves a sentence in or out', () => {
  const r = policyInputs({ sentences, labels, overrides: new Map([['s3', 'acclaim'], ['s1', 'attack'], ['s6', 'defense']]), candidates: cands });
  assert.deepEqual(r[0].inputs.map((i) => i.id), ['s0', 's3', 's6']);
  // 改成自我宣揚也要有政策主題：人格句子改類別還是不送
  const r2 = policyInputs({ sentences, labels, overrides: new Map([['s4', 'acclaim']]), candidates: cands });
  assert.ok(!r2[0].inputs.some((i) => i.id === 's4'));
});

test('policyInputs: a candidate with no sentences gets an empty list, and nothing is sent for other speakers', () => {
  const r = policyInputs({ sentences, labels, overrides: new Map(), candidates: [{ id: 'c3' }] });
  assert.deepEqual(r, [{ id: 'c3', inputs: [] }]);
});

const summary = (inputs: Record<string, string[]>, extra: Record<string, unknown> = {}): SummaryFile => ({
  model: 'm',
  at: 't',
  candidates: Object.entries(inputs).map(([id, ids]) => ({ id, inputIds: ids, directions: [], ...(extra[id] as object) })),
});
const current = (m: Record<string, string[]>) => Object.entries(m).map(([id, ids]) => ({ id, inputs: ids.map((i) => ({ id: i, time: 0, text: '', promise: false, evidence: false })) }));

test('staleCandidates: unchanged, added, removed, reordered, and no summary', () => {
  const s = summary({ c1: ['s0', 's1'], c2: ['s2'] });
  assert.deepEqual(staleCandidates(s, current({ c1: ['s0', 's1'], c2: ['s2'] })), []);
  assert.deepEqual(staleCandidates(s, current({ c1: ['s0', 's1', 's3'], c2: ['s2'] })), ['c1']);
  assert.deepEqual(staleCandidates(s, current({ c1: ['s0'], c2: ['s2'] })), ['c1']);
  assert.deepEqual(staleCandidates(s, current({ c1: ['s1', 's0'], c2: ['s9'] })), ['c1', 'c2']);
  assert.deepEqual(staleCandidates(null, current({ c1: ['s0'] })), []);
});

test('staleCandidates: a candidate without a result or with an error is not stale, and an irrelevant fix changes nothing', () => {
  const s = summary({ c1: ['s0'], c2: [] }, { c2: { error: '失敗' } });
  assert.deepEqual(staleCandidates(s, current({ c1: ['s0'], c2: ['s5'], c3: ['s7'] })), []); // c2 失敗、c3 沒有摘要
  const r = policyInputs({ sentences, labels, overrides: new Map([['s4', 'defense']]), candidates: cands }); // 人格句子改類別：送出的句子不變
  assert.deepEqual(staleCandidates(summary({ c1: ['s0', 's1'], c2: ['s2'] }), r), []);
});
