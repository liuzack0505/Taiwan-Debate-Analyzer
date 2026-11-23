// 問題被回答了多少、對回應的反應：送給 Jev 的內容和讀回來的結果（假的 Jev）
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

const { cutText, judgeAnswers, judgeReactions } = await import('../src/lib/server/jev.ts');
const { TURN_CHARS } = await import('../src/lib/server/questions.ts');
const cands = [{ id: 'c1', number: 1, name: '甲', label: '1號 甲' }, { id: 'c2', number: 2, name: '乙', label: '2號 乙' }];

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

test('the reaction judgment sends the opener, the reply and the unit; no answer is a challenge', async () => {
  bodies = [];
  answer = () => ({ choice: 'challenges', confidence: 0.8 });
  const r = await judgeReactions([{ id: 's7', speakerId: 'c1', question: '問題？', reply: '回答。', text: '你說錯了。' }], cands);
  assert.deepEqual(r.results, [{ id: 's7', kind: 'challenges', confidence: 0.8 }]);
  assert.deepEqual(bodies[0].state, { speaker: '1號 甲', question: '問題？', reply: '回答。', sentence: '你說錯了。' });
  assert.deepEqual(Object.keys(bodies[0].questions.reaction.criteria), ['accepts', 'challenges', 're_asks']);
  answer = () => ({});
  assert.equal((await judgeReactions([{ id: 's7', speakerId: 'c1', question: '問題？', reply: '回答。', text: '嗯。' }], cands)).results[0]!.kind, 'challenges');
});

test('cutText keeps short text as it is', () => {
  assert.equal(cutText('短短的。'), '短短的。');
});
