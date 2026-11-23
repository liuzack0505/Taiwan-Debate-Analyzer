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

test('Jev is not asked whether a unit is a question; the answer and reaction questions have their options', async () => {
  const Q = await import('../src/lib/server/questions.ts');
  const q = buildClassifyQuestions('c1', cands);
  assert.deepEqual(Object.keys(q), ['function', 'topic', 'target', 'defense_type']); // 沒有言語行為
  assert.equal('buildHostQuestions' in Q, false); // 主持人和媒體的單位不問 Jev
  const a = Q.buildAnswerQuestions();
  assert.deepEqual(Object.keys(a.answered.criteria!), ['reply', 'implicit', 'none']); // Bull 和 Mayer：回答、隱含回答、沒有回答
  assert.match(a.answered.instructions, /everything `speaker` said in response/); // 回應可能在好幾個時間點
  assert.match(a.answered.criteria!.reply, /several parts.*most of them/); // 好幾個子題：回應了大部分就算
  assert.match(a.non_reply_type.criteria!.attack_questioner, /cross-examination/); // 交叉詰問裡攻擊提問的對手算「攻擊提問者」
  assert.equal(Object.keys(a.non_reply_type.criteria!).length, 12);
  assert.deepEqual(Object.keys(Q.buildReactionQuestion().reaction.criteria!), ['accepts', 'challenges', 're_asks']); // 換話題是新的開啟，不是反應
  // 給 Jev 的說明是英文、不提程式碼
  for (const x of [...Object.values(q), ...Object.values(a), ...Object.values(Q.buildReactionQuestion())]) assert.doesNotMatch(x.instructions, /[{}]|=>|\bconst\b/);
});

test('every value has a Chinese label', async () => {
  const L = await import('../src/lib/shared/labels.ts');
  const { buildAnswerQuestions, buildReactionQuestion } = await import('../src/lib/server/questions.ts');
  for (const k of Object.keys(buildAnswerQuestions().answered.criteria!)) assert.ok(L.ANSWERED_LABELS[k], k);
  for (const k of Object.keys(buildAnswerQuestions().non_reply_type.criteria!)) assert.ok(L.NON_REPLY_LABELS[k], k);
  for (const k of Object.keys(buildReactionQuestion().reaction.criteria!)) assert.ok(L.REACTION_LABELS[k], k);
  assert.deepEqual(Object.keys(L.SECTION_LABELS), ['statement', 'question', 'cross']);
});
