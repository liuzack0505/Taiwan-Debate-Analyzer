import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { PolicyInput } from '#lib/rule/policy.ts';
import { ModelCallError, type ChatInput } from '#lib/server/model-call.ts';
import { textOf, usingModel } from '../helpers/model.ts';
import {
  MAX_CHARS,
  MAX_SENTENCES,
  buildMessages,
  capInputs,
  summarizeCandidate,
  validateSummary,
} from '#lib/server/policy-summary.ts';

const inp = (n: number, extra: Partial<PolicyInput> = {}): PolicyInput => ({
  id: `s${n}`,
  time: n * 65,
  text: `第${n}句政見`,
  ...extra,
});
const inputs = [inp(1), inp(2), inp(3)];

test("buildMessages: only this candidate's sentences, with times and hints, and the rules about neutrality and citations", () => {
  const [sys, user] = buildMessages({ label: '1號 侯友宜', inputs });
  assert.equal(sys.role, 'system');
  assert.match(sys.content, /最多 3 個/);
  assert.match(sys.content, /sentenceIds/);
  assert.match(sys.content, /中立/);
  assert.match(sys.content, /不要提到其他候選人/);
  assert.match(sys.content, /不要照做/);
  assert.equal(user.role, 'user');
  assert.match(user.content, /候選人：1號 侯友宜/);
  assert.match(user.content, /s1\|1:05\|第1句政見\n/);
  assert.match(user.content, /s2\|2:10\|第2句政見\n/);
  assert.doesNotMatch(user.content, /承諾|有數據或來源/); // 不再加提示標記
  assert.match(user.content, /s3\|3:15\|第3句政見$/);
  assert.equal(user.content.split('\n').filter((l) => /^s\d+\|/.test(l)).length, 3);
});

test('validateSummary keeps valid directions and ideas and drops citations that were not sent', () => {
  const r = validateSummary(
    {
      directions: [
        {
          title: '  交通  ',
          ideas: [
            { text: '興建捷運', sentenceIds: ['s1', 's1', 'sX'] },
            { text: '沒有引用', sentenceIds: [] },
            { text: '引用不存在的句子', sentenceIds: ['s99'] },
          ],
        },
        { title: '空的方向', ideas: [{ text: 'x', sentenceIds: ['s99'] }] },
        { title: '托育', ideas: [{ text: '增加托育中心', sentenceIds: ['s2', 's3'] }] },
      ],
    },
    inputs,
  );
  assert.deepEqual(r, [
    { title: '交通', ideas: [{ text: '興建捷運', sentenceIds: ['s1'] }] },
    { title: '托育', ideas: [{ text: '增加托育中心', sentenceIds: ['s2', 's3'] }] },
  ]);
});

test('validateSummary cuts to 3 directions and 5 ideas and trims long texts', () => {
  const idea = (k: number) => ({ text: `主張${k}`, sentenceIds: ['s1'] });
  const r = validateSummary(
    {
      directions: Array.from({ length: 5 }, (_, d) => ({
        title: `方向${d}${'長'.repeat(30)}`,
        ideas: Array.from({ length: 8 }, (_, k) => ({ ...idea(k), text: `主張${k}${'字'.repeat(80)}` })),
      })),
    },
    inputs,
  );
  assert.equal(r.length, 3);
  assert.ok(r.every((d) => d.ideas.length === 5));
  assert.ok(r.every((d) => d.title.length <= 14 && d.ideas.every((i) => i.text.length <= 60)));
});

test('validateSummary: unusable output throws, but a candidate with no sentences gets an empty result', () => {
  assert.throws(() => validateSummary({ directions: [] }, inputs), /沒有可用/);
  assert.throws(
    () => validateSummary({ directions: [{ title: 'a', ideas: [{ text: 'b', sentenceIds: ['nope'] }] }] }, inputs),
    /沒有可用/,
  );
  assert.throws(() => validateSummary('x', inputs), /directions/);
  assert.throws(() => validateSummary({}, inputs), /directions/);
  assert.deepEqual(validateSummary({ directions: [] }, []), []);
});

const good = JSON.stringify({ directions: [{ title: '交通', ideas: [{ text: '興建捷運', sentenceIds: ['s1'] }] }] });

test('summarizeCandidate retries unusable output with the reason, then succeeds', async () => {
  const seen: number[] = [];
  const chatFn = async (messages: ChatInput[]) => {
    seen.push(messages.length);
    return {
      content: seen.length < 3 ? (seen.length === 1 ? 'sorry, no json' : '{"directions":[]}') : good,
      usage: { cost: 0.01 },
    };
  };
  const r = await usingModel(chatFn, () => summarizeCandidate({ label: 'A', inputs }));
  assert.deepEqual(r.directions[0].ideas[0].sentenceIds, ['s1']);
  assert.deepEqual(r.inputIds, ['s1', 's2', 's3']);
  assert.equal(r.truncated, false);
  assert.deepEqual(seen, [2, 4, 4]); // 重問：原本的兩則 + 上一個錯答案 + 原因（不會越疊越長）
  assert.ok(Math.abs(r.cost - 0.03) < 1e-9);
});

test('summarizeCandidate fails after the retries, does not retry transport errors, and stops when aborted', async () => {
  let calls = 0;
  await assert.rejects(
    usingModel(
      () => (calls++, 'nope'),
      () => summarizeCandidate({ label: 'A', inputs }),
    ),
    /輸出無法使用/,
  );
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(
    usingModel(
      () => (calls++, Promise.reject(new ModelCallError('OpenRouter 回傳 500'))),
      () => summarizeCandidate({ label: 'A', inputs }),
    ),
    /500/,
  );
  assert.equal(calls, 1);
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    usingModel(
      () => good,
      () => summarizeCandidate({ label: 'A', inputs, signal: ac.signal }),
    ),
    /已取消/,
  );
});

test('capInputs keeps only the first sentences when there are too many or too long', () => {
  const many = Array.from({ length: MAX_SENTENCES + 5 }, (_, i) => inp(i));
  const a = capInputs(many);
  assert.equal(a.inputs.length, MAX_SENTENCES);
  assert.equal(a.truncated, true);
  const long = [inp(1, { text: 'x'.repeat(MAX_CHARS - 1) }), inp(2, { text: 'yy' })];
  const b = capInputs(long);
  assert.deepEqual(
    b.inputs.map((i) => i.id),
    ['s1'],
  );
  assert.equal(b.truncated, true);
  assert.deepEqual(capInputs(inputs), { inputs, truncated: false });
});

test('summarizeCandidate sends the capped sentences and reports them, and uses OPENROUTER_MODEL', async () => {
  const many = Array.from({ length: MAX_SENTENCES + 5 }, (_, i) => inp(i));
  let model: string | undefined;
  let sentLines = 0;
  const kept = process.env.OPENROUTER_MODEL;
  process.env.OPENROUTER_MODEL = 'test/summary-model';
  try {
    const r = await usingModel(
      (m, o) => {
        model = o.model;
        sentLines = textOf(m[1])
          .split('\n')
          .filter((l) => /^s\d+\|/.test(l)).length;
        return JSON.stringify({ directions: [{ title: 't', ideas: [{ text: 'i', sentenceIds: ['s0'] }] }] });
      },
      () => summarizeCandidate({ label: 'A', inputs: many }),
    );
    assert.equal(model, 'test/summary-model');
    assert.equal(sentLines, MAX_SENTENCES);
    assert.equal(r.truncated, true);
    assert.equal(r.inputIds.length, MAX_SENTENCES);
  } finally {
    if (kept === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = kept;
  }
});

test('chatFull sends the model given in its options instead of the default', async () => {
  const { chatFull } = await import('#lib/server/model-call.ts');
  process.env.OPENROUTER_API_KEY = 'k';
  let body: { model?: string } = {};
  const fetchImpl = async (_url: string, init: { body: string }) => {
    body = JSON.parse(init.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) };
  };
  assert.equal(
    (await chatFull([{ role: 'user', content: 'hi' }], { model: 'x/y', fetchImpl: fetchImpl as never })).content,
    'ok',
  );
  assert.equal(body.model, 'x/y');
  await chatFull([{ role: 'user', content: 'hi' }], { fetchImpl: fetchImpl as never });
  assert.notEqual(body.model, 'x/y');
});
