// 複查低信心（src/lib/server/recheck.ts）：問哪些欄位、請求、檢查、重問一次、留下通過的部分、答案放進欄位
import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Label } from '../src/lib/shared/types.ts';
import { buildAnswerQuestions, buildClassifyQuestions } from '../src/lib/server/questions.ts';
import { applyFollowUpRecheck, applyJudgmentRecheck, applyLabelRecheck, buildRecheckMessages, judgmentQuestions, lowFields, RECHECK_REQUEST, RECHECK_SYSTEM, recheckBatch, validateRecheck, type RecheckItem } from '../src/lib/server/recheck.ts';
import { SpeakerError } from '../src/lib/server/speakers.ts';

const label = (over: Partial<Label> = {}): Label => ({ id: 's1', function: 'attack', functionConfidence: 0.97, functionProbs: {}, topic: 'character', topicConfidence: 0.49, target: 'c1', targetConfidence: 0.85, defenseType: 'counter_attack', defenseConfidence: 0.93, speechAct: 'question', speechActConfidence: 0.74, ...over });
const cands = [{ id: 'c1', label: '1號 甲' }, { id: 'c2', label: '2號 乙' }];

test('only the fields below the threshold are asked, and only once', () => {
  assert.deepEqual(lowFields(label(), 0.5).map((f) => f.qid), ['topic']);
  assert.deepEqual(lowFields(label({ speechActConfidence: 0.1, functionConfidence: 0.3 }), 0.5).map((f) => f.qid), ['function', 'topic', 'speech_act']);
  assert.deepEqual(lowFields(label({ recheck: { topic: 'policy' } }), 0.5), []); // 問過了（答案一樣也算）
  assert.deepEqual(lowFields(label({ speechAct: undefined, speechActConfidence: undefined }), 0.5).map((f) => f.qid), ['topic']); // 沒有提問或陳述的舊欄位不問
  assert.deepEqual(lowFields(label(), 0), []);
});

const items = (): RecheckItem[] => [{ id: 's1', state: { sentence: 'x' }, questions: { speech_act: buildClassifyQuestions('c2', cands).speech_act, topic: buildClassifyQuestions('c2', cands).topic } }, { id: 's2:c1', state: {}, questions: buildAnswerQuestions() }];

test('the request: system prompt, the cached transcript, the batch as JSON, no temperature', () => {
  const m = buildRecheckMessages('s1|甲|你好', items());
  assert.equal(m[0].content, RECHECK_SYSTEM);
  const parts = m[1].content as { text: string; cache_control?: unknown }[];
  assert.equal(parts[0].text, '整場辯論的逐字稿：\n\ns1|甲|你好');
  assert.deepEqual(parts[0].cache_control, { type: 'ephemeral' });
  assert.equal(parts[1].cache_control, undefined);
  assert.deepEqual(JSON.parse(parts[1].text.split('\n').slice(1).join('\n')), items());
  assert.equal(RECHECK_REQUEST.temperature, null);
});

test('the check: values must be choices of their question; every item once; passing fields are kept', () => {
  const ok = validateRecheck({ items: [{ id: 's1', answers: { speech_act: 'assertion', topic: 'policy' } }, { id: 's2:c1', answers: { answered: 'none', non_reply_type: 'ignore_question' } }] }, items());
  assert.deepEqual(ok.errors, []);
  const bad = validateRecheck({ items: [{ id: 's1', answers: { speech_act: 'maybe', topic: 'policy' } }, { id: 's1', answers: {} }, { id: 'zz', answers: {} }] }, items());
  assert.deepEqual(bad.answers.get('s1'), { topic: 'policy' });
  assert.equal(bad.errors.length, 4); // maybe 不是選項、s1 出現兩次、zz 不在這批、少了 s2:c1
  assert.deepEqual(validateRecheck({}, items()).errors, ['沒有 items 陣列']);
});

test('a bad answer is asked once more with the problems; passing fields of both answers are kept; a field that still fails has no answer', async () => {
  const sent: unknown[][] = [];
  let n = 0;
  const chatFn = async (messages: unknown[]) => {
    sent.push(messages);
    n++;
    const content = n === 1 ? { items: [{ id: 's1', answers: { speech_act: 'maybe', topic: 'policy' } }, { id: 's2:c1', answers: { answered: 'reply', non_reply_type: 'ignore_question' } }] } : { items: [{ id: 's1', answers: { speech_act: 'maybe', topic: 'policy' } }, { id: 's2:c1', answers: { answered: 'reply', non_reply_type: 'ignore_question' } }] };
    return { content: JSON.stringify(content), usage: { cost: 0.01 } };
  };
  const r = await recheckBatch(items(), 't', { chatFn: chatFn as never, model: 'm' });
  assert.equal(r.requests, 2);
  assert.equal(r.cost, 0.02);
  assert.equal(sent.length, 2);
  assert.match((sent[1].at(-1) as { content: string }).content, /不是選項/);
  assert.deepEqual(r.answers.get('s1'), { topic: 'policy' }); // speech_act 沒有答案：留著 Jev 的
  assert.ok(r.errors.length > 0);
});

test('a network error stops the batch and is not swallowed', async () => {
  await assert.rejects(recheckBatch(items(), 't', { chatFn: (async () => { throw new SpeakerError('斷線'); }) as never, model: 'm' }), /斷線/);
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(recheckBatch(items(), 't', { signal: ac.signal, chatFn: (async () => ({ content: '{}' })) as never, model: 'm' }), /已取消/);
});

test('the new answer replaces the field; the answer of Jev is kept; the confidence stays; the same value counts as asked', () => {
  const l = applyLabelRecheck(label({ speechActConfidence: 0.1 }), { speech_act: 'assertion', topic: 'character' });
  assert.equal(l.speechAct, 'assertion');
  assert.equal(l.topic, 'character');
  assert.deepEqual(l.recheck, { speechAct: 'question', topic: 'character' });
  assert.equal(l.speechActConfidence, 0.1);
  assert.deepEqual(lowFields(l, 0.5), []); // 都問過了
  const j = applyJudgmentRecheck({ answered: 'implicit', nonReply: null, confidence: 0.04 }, { answered: 'none', non_reply_type: 'ignore_question' });
  assert.deepEqual(j, { answered: 'none', nonReply: 'ignore_question', confidence: 0.04, recheck: { answered: 'implicit', nonReply: null } });
  assert.equal(applyJudgmentRecheck({ answered: 'none', nonReply: 'decline', confidence: 0.3 }, { answered: 'reply' }).nonReply, null);
  assert.equal(applyFollowUpRecheck({ kind: 'moves_on', confidence: 0.2 }, { follow_up: 'challenges' }).kind, 'challenges');
  assert.deepEqual(applyFollowUpRecheck<{ kind: string; confidence: number; recheck?: { kind: string } }>({ kind: 'moves_on', confidence: 0.2 }, { follow_up: 'challenges' }).recheck, { kind: 'moves_on' });
});

test('a judgment is asked when `answered` is low (both questions) or when only the type of non-reply is low (that question only)', () => {
  const keys = (j: Parameters<typeof judgmentQuestions>[0]) => Object.keys(judgmentQuestions(j, 0.5) ?? {});
  assert.deepEqual(keys({ answered: 'reply', confidence: 0.3 }), ['answered', 'non_reply_type']);
  assert.deepEqual(keys({ answered: 'none', confidence: 0.9, nonReplyConfidence: 0.3 }), ['non_reply_type']);
  assert.deepEqual(keys({ answered: 'none', confidence: 0.3, nonReplyConfidence: 0.3 }), ['answered', 'non_reply_type']);
  assert.deepEqual(keys({ answered: 'none', confidence: 0.9, nonReplyConfidence: 0.8 }), []);
  assert.deepEqual(keys({ answered: 'reply', confidence: 0.9, nonReplyConfidence: 0.1 }), []); // 有回答：沒有「不回答的方式」
  assert.deepEqual(keys({ answered: 'none', confidence: 0.3, recheck: { answered: 'none', nonReply: null } } as never), []); // 問過了
  // 只換問了的那一題：有回答不變，只有方式換
  const j = applyJudgmentRecheck({ answered: 'none', nonReply: 'ignore_question', confidence: 0.9 }, { non_reply_type: 'attack_questioner' });
  assert.deepEqual(j, { answered: 'none', nonReply: 'attack_questioner', confidence: 0.9, recheck: { answered: 'none', nonReply: 'ignore_question' } });
});
