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

test('parseEdits refuses a field it does not know, such as the removed evidence field', () => {
  assert.equal(parseEdits({ s1: { topic: 'character', hasEvidence: true } }), null);
  assert.equal(parseEdits({ s2: { isPromise: false } }), null);
});

test('the speech act, the parent and the follow-up of a unit are kept only when they differ from the model', async () => {
  const { effFollowUp, effParent } = await import('../src/lib/shared/label-edits.ts');
  const m = label('s5', { speechAct: 'assertion' });
  assert.deepEqual(trimEdit({ speechAct: 'question', repliesTo: 's2', followUp: 'challenges' }, m, { parent: 's2', followUp: 'moves_on' }), { speechAct: 'question', followUp: 'challenges' });
  assert.equal(trimEdit({ speechAct: 'assertion', repliesTo: 'none' }, m, { parent: null }), null); // 和模型一樣（沒有上層）
  assert.deepEqual(trimEdit({ repliesTo: 'none' }, m, { parent: 's2' }), { repliesTo: 'none' });
  // 模型沒有給言語行為：使用者選的就留著
  assert.deepEqual(trimEdit({ speechAct: 'question' }, label('s6')), { speechAct: 'question' });
  assert.equal(withEdits([['s5', m]], { s5: { speechAct: 'question' } }).get('s5')!.speechAct, 'question');
  const replies = new Map<string, string | null>([['s5', 's2'], ['s6', null]]);
  assert.equal(effParent('s5', replies, null), 's2');
  assert.equal(effParent('s5', replies, { s5: { repliesTo: 'none' } }), null);
  assert.equal(effParent('s6', replies, new Map([['s6', { repliesTo: 's1' }]])), 's1');
  assert.equal(effFollowUp('s5', new Map([['s5', { kind: 'moves_on' }]]), { s5: { followUp: 're_asks' } }), 're_asks');
});

test('a judgment of a question for a candidate: the edit wins; only "none" has a non-reply type; a question the model did not judge can be judged by hand', async () => {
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

test('the points of a unit: kept as a sorted list only when it differs from the model; a host unit can have them', async () => {
  const { trimPointTitle } = await import('../src/lib/shared/label-edits.ts');
  const m = label('s1');
  assert.deepEqual(trimEdit({ points: ['p10', 'p2'] }, m, { points: ['p2'] }), { points: ['p2', 'p10'] });
  assert.equal(trimEdit({ points: ['p3', 'p2'] }, m, { points: ['p2', 'p3'] }), null, 'the same points in another order are the model value');
  assert.deepEqual(trimEdit({ points: [] }, m, { points: ['p2'] }), { points: [] }, 'no point is a correction when the model gave one');
  assert.equal(trimEdit({ points: [] }, m, {}), null);
  assert.deepEqual(trimEdit({ points: ['p1'], topic: 'policy' }, undefined, {}), { points: ['p1'] }, 'a unit with no label keeps only its points');
  assert.equal(trimEdit({ topic: 'character' }, undefined, {}), null);
  assert.deepEqual(trimPointTitle(' 都更的同意門檻 ', '都更'), { title: '都更的同意門檻' });
  assert.equal(trimPointTitle('都更', '都更'), null);
  assert.equal(trimPointTitle('  ', '都更'), null);
});

test('parseEdits: points on unit keys and a title on point keys, nothing else', () => {
  assert.deepEqual(parseEdits({ s3: { points: ['p2', 'p1'] }, s4: { points: [] }, p2: { title: ' 新標題 ' } }), { s3: { points: ['p1', 'p2'] }, s4: { points: [] }, p2: { title: '新標題' } });
  assert.equal(parseEdits({ s3: { points: ['p1', 'p1'] } }), null, 'the same point twice');
  assert.equal(parseEdits({ s3: { points: ['x1'] } }), null);
  assert.equal(parseEdits({ s3: { points: 'p1' } }), null);
  assert.equal(parseEdits({ 's3:c1': { points: ['p1'] } }), null);
  assert.equal(parseEdits({ p2: { points: ['p1'] } }), null);
  assert.equal(parseEdits({ p2: { title: '' } }), null);
  assert.equal(parseEdits({ p2: { title: 'x'.repeat(41) } }), null);
  assert.equal(parseEdits({ s3: { title: '標題' } }), null, 'a unit has no title');
});
