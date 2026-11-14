// 主持人和媒體單位的作用、問題被回答了多少、追問：送給 Jev 的內容和讀回來的結果（假的 Jev）
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll as after, test } from 'vitest';

let bodies: { state: Record<string, unknown>; questions: Record<string, { criteria: Record<string, string> }> }[] = [];
let answer: (q: string) => unknown = () => ({});
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const b = JSON.parse(body);
    bodies.push(b);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ usage: { input_tokens: 7 }, answers: Object.fromEntries(Object.keys(b.questions).map((k) => [k, answer(k)])) }));
  });
});
await new Promise<void>((r) => fake.listen(0, r));
process.env.JEV_ENDPOINT = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/systemone`;
process.env.TYPESAFE_API_KEY = 'test';
delete process.env.MOCK;
after(() => fake.close());

const { cutText, hostActs, judgeAnswers, judgeFollowUps } = await import('../src/lib/server/jev.ts');
const { TURN_CHARS } = await import('../src/lib/server/questions.ts');
const cands = [{ id: 'c1', number: 1, name: '甲', label: '1號 甲' }, { id: 'c2', number: 2, name: '乙', label: '2號 乙' }];

test('the host act sends the speaker and the context; the answer becomes the act, and an unknown answer is procedural', async () => {
  bodies = [];
  answer = () => ({ choice: 'question', confidence: 0.9 });
  const item = { id: 's4', speaker: '媒體提問人', text: '請兩位候選人告訴國人您的願景。', context: ['主持人：接下來是媒體提問。'], contextAfter: ['沈伯洋：謝謝。'] };
  const r = await hostActs([item]);
  assert.deepEqual(r.results, [{ id: 's4', act: 'question', confidence: 0.9 }]);
  assert.deepEqual(bodies[0].state, { speaker: '媒體提問人', context_before: ['主持人：接下來是媒體提問。'], sentence: '請兩位候選人告訴國人您的願景。', context_after: ['沈伯洋：謝謝。'] });
  assert.deepEqual(Object.keys(bodies[0].questions.speech_act.criteria), ['question', 'procedural', 'context']);
  assert.equal(r.inputTokens, 7);
  answer = () => ({});
  assert.equal((await hostActs([item])).results[0]!.act, 'procedural');
});

test('the answer judgment sends the question and the reply, cut at the start and the end; only "none" has a non-reply type', async () => {
  bodies = [];
  const long = '開'.repeat(800) + '中'.repeat(800) + '尾'.repeat(800);
  answer = (k) => (k === 'answered' ? { choice: 'none', confidence: 0.7 } : { choice: 'political_point', confidence: 0.6 });
  const r = await judgeAnswers([{ key: 's3:c2', speakerId: 'c2', question: '你知道原因嗎？', reply: long }], cands);
  assert.deepEqual(r.results, [{ key: 's3:c2', answered: 'none', nonReply: 'political_point', confidence: 0.7, nonReplyConfidence: 0.6 }]);
  const sent = bodies[0].state.reply as string;
  assert.ok(sent.length <= TURN_CHARS);
  assert.ok(sent.startsWith('開') && sent.endsWith('尾') && sent.includes('……'));
  assert.deepEqual(Object.keys(bodies[0].questions), ['answered', 'non_reply_type']);
  for (const choice of ['reply', 'implicit']) {
    answer = (k) => (k === 'answered' ? { choice, confidence: 0.9 } : { choice: 'decline', confidence: 0.5 });
    assert.equal((await judgeAnswers([{ key: 's3:c2', speakerId: 'c2', question: '?', reply: '答' }], cands)).results[0]!.nonReply, null);
  }
});

test('the follow-up judgment sends the question, the reply and the unit', async () => {
  bodies = [];
  answer = () => ({ choice: 'challenges', confidence: 0.8 });
  const r = await judgeFollowUps([{ id: 's7', speakerId: 'c1', question: '問題？', reply: '回答。', text: '你說錯了。' }], cands);
  assert.deepEqual(r.results, [{ id: 's7', kind: 'challenges', confidence: 0.8 }]);
  assert.deepEqual(bodies[0].state, { speaker: '1號 甲', question: '問題？', reply: '回答。', sentence: '你說錯了。' });
});

test('cutText keeps short text as it is', () => {
  assert.equal(cutText('短短的。'), '短短的。');
});
