import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseEdits, trimEdit, withEdits } from '../src/lib/shared/label-edits.ts';
import type { Label } from '../src/lib/shared/types.ts';

const label = (id: string, o: Partial<Label> = {}): Label => ({ id, function: 'attack', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 0.9, target: 'c2', targetConfidence: 0.9, defenseType: 'not_defense', defenseConfidence: 0.9, ...o });

test('withEdits applies the corrected fields and leaves the rest and the original alone', () => {
  const a = label('s1');
  const labels = new Map([['s1', a], ['s2', label('s2')]]);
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
  assert.deepEqual(parseEdits({ s1: { topic: 'policy', target: 'c2', defenseType: 'denial' }, s2: { target: 'none' }, s3: { target: 'other_actor' }, s4: {} }), { s1: { topic: 'policy', target: 'c2', defenseType: 'denial' }, s2: { target: 'none' }, s3: { target: 'other_actor' } });
  for (const bad of [null, [], 'x', { s1: { topic: 'weather' } }, { s1: { defenseType: 'lie' } }, { s1: { target: 'zz' } }, { s1: { function: 'attack' } }, { s1: 3 }, { '': { topic: 'policy' } }]) assert.equal(parseEdits(bad), null);
});

test('parseEdits drops an old evidence correction instead of refusing the whole object', () => {
  // 舊版存過「具體證據」的修正：讀的時候丟掉，同一句的其他修正照樣保留
  assert.deepEqual(parseEdits({ s1: { topic: 'character', hasEvidence: true }, s2: { hasEvidence: false }, s3: { hasEvidence: 'yes' } }), { s1: { topic: 'character' } });
});

test('the speech act, the parent and the follow-up of a unit are kept only when they differ from the model', async () => {
  const { effFollowUp, effParent } = await import('../src/lib/shared/label-edits.ts');
  const m = label('s5', { speechAct: 'assertion' });
  assert.deepEqual(trimEdit({ speechAct: 'question', repliesTo: 's2', followUp: 'challenges' }, m, { parent: 's2', followUp: 'moves_on' }), { speechAct: 'question', followUp: 'challenges' });
  assert.equal(trimEdit({ speechAct: 'assertion', repliesTo: 'none' }, m, { parent: null }), null); // 和模型一樣（沒有上層）
  assert.deepEqual(trimEdit({ repliesTo: 'none' }, m, { parent: 's2' }), { repliesTo: 'none' });
  // 舊的分析沒有言語行為：使用者選的就留著
  assert.deepEqual(trimEdit({ speechAct: 'question' }, label('s6')), { speechAct: 'question' });
  assert.equal(withEdits([['s5', m]], { s5: { speechAct: 'question' } }).get('s5')!.speechAct, 'question');
  const replies = new Map<string, string | null>([['s5', 's2'], ['s6', null]]);
  assert.equal(effParent('s5', replies, null), 's2');
  assert.equal(effParent('s5', replies, { s5: { repliesTo: 'none' } }), null);
  assert.equal(effParent('s6', replies, new Map([['s6', { repliesTo: 's1' }]])), 's1');
  assert.equal(effFollowUp('s5', new Map([['s5', { kind: 'moves_on' }]]), { s5: { followUp: 're_asks' } }), 're_asks');
});

test('a judgment of a question for a candidate: the edit wins; only "none" has a non-reply type; an old analysis can be judged by hand', async () => {
  const { effJudgment, trimJudgment } = await import('../src/lib/shared/label-edits.ts');
  const model = { answered: 'none', nonReply: 'ignore_question' };
  assert.deepEqual(trimJudgment({ answered: 'none', nonReply: 'attack_questioner' }, model), { nonReply: 'attack_questioner' });
  assert.equal(trimJudgment({ answered: 'none', nonReply: 'ignore_question' }, model), null);
  assert.deepEqual(trimJudgment({ answered: 'implicit' }, undefined), { answered: 'implicit' });
  const j = new Map([['s3:c2', model]]);
  assert.deepEqual(effJudgment('s3:c2', j, { 's3:c2': { nonReply: 'attack_questioner' } }), { answered: 'none', nonReply: 'attack_questioner' });
  assert.deepEqual(effJudgment('s3:c2', j, { 's3:c2': { answered: 'reply' } }), { answered: 'reply', nonReply: null });
  assert.deepEqual(effJudgment('s3:c2', j, { 's3:c2': { answered: 'implicit' } }), { answered: 'implicit', nonReply: null }); // 隱含回答不是不回答
  assert.equal(effJudgment('s9:c1', j, null), null); // 沒有分析過
  assert.deepEqual(effJudgment('s9:c1', j, { 's9:c1': { answered: 'none', nonReply: 'incomplete_reply' } }), { answered: 'none', nonReply: 'incomplete_reply' });
});

test('parseEdits accepts the new fields and keys with known values only', () => {
  const ok = { s1: { speechAct: 'question', repliesTo: 's0', followUp: 'challenges' }, s2: { repliesTo: 'none' }, 's3:c2': { answered: 'none', nonReply: 'political_point' } };
  assert.deepEqual(parseEdits(ok), ok);
  for (const bad of [{ s1: { speechAct: 'shout' } }, { s1: { repliesTo: 'x9' } }, { s1: { followUp: 'cheers' } }, { 's3:c2': { answered: 'maybe' } }, { 's3:c2': { answered: 'full' } }, { 's3:c2': { nonReply: 'lie' } }, { 's3:c2': { topic: 'policy' } }, { 's3:x': { answered: 'full' } }, { s1: { answered: 'full' } }])
    assert.equal(parseEdits(bad), null, JSON.stringify(bad));
});
