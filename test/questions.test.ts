import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildClassifyQuestions } from '../src/lib/server/questions.ts';

const cands = [
  { id: 'c1', label: '1號 甲' },
  { id: 'c2', label: '2號 乙' },
];

test('the classify questions no longer ask for evidence or a promise', () => {
  const q = buildClassifyQuestions('c1', cands);
  assert.equal('has_evidence' in q, false);
  assert.equal('is_promise' in q, false);
  assert.ok(Object.values(q).every((x) => x.type !== 'noul'));
});

test('the unit asks for a speech act; the host act, answer and follow-up questions have their options', async () => {
  const { buildAnswerQuestions, buildFollowUpQuestion, buildHostQuestions, HOST_ACTS } = await import('../src/lib/server/questions.ts');
  const q = buildClassifyQuestions('c1', cands);
  assert.deepEqual(Object.keys(q.speech_act.criteria!), ['question', 'assertion', 'other']);
  const r = buildHostQuestions();
  assert.deepEqual(Object.keys(r.speech_act.criteria!), ['question', 'procedural', 'context']);
  assert.deepEqual([...HOST_ACTS], ['question', 'procedural', 'context']);
  assert.match(r.speech_act.instructions, /moderator or a journalist/);
  const a = buildAnswerQuestions();
  assert.deepEqual(Object.keys(a.answered.criteria!), ['reply', 'implicit', 'none']); // Bull 和 Mayer：回答、隱含回答、沒有回答
  assert.match(a.non_reply_type.criteria!.attack_questioner, /cross-examination/); // 交叉詰問裡攻擊提問的對手算「攻擊提問者」
  assert.equal(Object.keys(a.non_reply_type.criteria!).length, 12);
  assert.deepEqual(Object.keys(buildFollowUpQuestion().follow_up.criteria!), ['accepts', 'challenges', 're_asks', 'moves_on']);
  // 給 Jev 的說明是英文、不提程式碼
  for (const x of [...Object.values(q), ...Object.values(r), ...Object.values(a)]) assert.doesNotMatch(x.instructions, /[{}]|=>|\bconst\b/);
});

test('every new value has a Chinese label', async () => {
  const L = await import('../src/lib/shared/labels.ts');
  const { buildAnswerQuestions, buildFollowUpQuestion } = await import('../src/lib/server/questions.ts');
  const q = buildClassifyQuestions('c1', cands);
  for (const k of Object.keys(q.speech_act.criteria!)) assert.ok(L.SPEECH_ACT_LABELS[k], k);
  for (const k of Object.keys(buildAnswerQuestions().answered.criteria!)) assert.ok(L.ANSWERED_LABELS[k], k);
  for (const k of Object.keys(buildAnswerQuestions().non_reply_type.criteria!)) assert.ok(L.NON_REPLY_LABELS[k], k);
  for (const k of Object.keys(buildFollowUpQuestion().follow_up.criteria!)) assert.ok(L.FOLLOW_UP_LABELS[k], k);
  assert.deepEqual(Object.keys(L.SECTION_LABELS), ['statement', 'question', 'cross']);
});
