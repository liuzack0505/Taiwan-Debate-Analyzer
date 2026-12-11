import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildClassifyQuestions } from '#lib/server/analysis/questions.ts';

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

test('Jev is not asked whether a unit is a question, whether a question was answered, or what a reaction does', async () => {
  const Q = await import('#lib/server/analysis/questions.ts');
  const q = buildClassifyQuestions('c1', cands);
  assert.deepEqual(Object.keys(q), ['function', 'topic', 'target', 'defense_type']); // 沒有言語行為
  assert.equal('buildHostQuestions' in Q, false); // 主持人和媒體的單位不問 Jev
  for (const gone of ['buildAnswerQuestions', 'buildReactionQuestion']) assert.equal(gone in Q, false, gone);
  // 給 Jev 的說明是英文、不提程式碼
  for (const x of Object.values(q)) assert.doesNotMatch(x.instructions, /[{}]|=>|\bconst\b/);
});

test('every value has a Chinese label', async () => {
  const L = await import('#lib/definition/label.ts');
  for (const gone of ['ANSWERED_LABELS', 'NON_REPLY_LABELS', 'REACTION_LABELS', 'VERDICT_ICONS'])
    assert.equal(gone in L, false, gone);
  assert.deepEqual(Object.keys(L.SECTION_LABELS), ['statement', 'question', 'cross']);
});
