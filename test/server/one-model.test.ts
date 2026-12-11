// 找候選人、講者模型和政見摘要用同一個模型：OPENROUTER_MODEL 改一次，三步都換；沒設就是 Claude Haiku 5.5
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'vitest';
import { summarizeCandidate } from '#lib/server/policy-summary.ts';
import { chatFull, setModelAdapter, type FetchLike } from '#lib/server/model-call.ts';
import { identifyCandidates } from '#lib/server/speakers/speaker-marks.ts';
import { nameTurns } from '#lib/server/speakers/turn-names.ts';

const keys = ['MOCK', 'TYPESAFE_API_KEY', 'OPENROUTER_API_KEY', 'OPENROUTER_MODEL'] as const;
let saved: Record<string, string | undefined>;
beforeEach(() => {
  saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  delete process.env.MOCK;
  delete process.env.OPENROUTER_MODEL;
  process.env.OPENROUTER_API_KEY = 'x';
});
afterEach(() => {
  for (const k of keys)
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
});

// 真的 OpenRouter 請求（chatFull），只換掉網路：記下每個請求送出的模型，依步驟回一個能用的答案
async function modelsSent(): Promise<Record<string, string>> {
  const sent: Record<string, string> = {};
  const via = async <T>(step: string, answer: string, run: () => Promise<T>) => {
    const fetchImpl = (async (_url, init) => {
      sent[step] = JSON.parse(init.body).model;
      return { ok: true, json: async () => ({ choices: [{ message: { content: answer } }] }) };
    }) as FetchLike;
    const restore = setModelAdapter((messages, opts) => chatFull(messages, { ...opts, fetchImpl }));
    try {
      return await run();
    } finally {
      restore();
    }
  };
  await via('candidates', JSON.stringify({ candidates: [{ name: '沈伯洋' }] }), () =>
    identifyCandidates({ meta: { title: '沈伯洋 蔣萬安 辯論會' } }),
  );
  await via('turns', JSON.stringify({ turns: [{ n: 0, speaker: 'c1', kind: 'statement' }] }), () =>
    nameTurns({
      turns: [{ piece: 0, voice: 0, start: 0, end: 9, text: '我是沈伯洋。' }],
      candidates: [{ id: 'c1', name: '沈伯洋' }],
      moderator: null,
    }),
  );
  await via(
    'summary',
    JSON.stringify({ directions: [{ title: '住宅', ideas: [{ text: '蓋社會住宅', sentenceIds: ['s0'] }] }] }),
    () => summarizeCandidate({ label: '沈伯洋', inputs: [{ id: 's0', time: 0, text: '蓋社會住宅' }] }),
  );
  return sent;
}

test('with no OPENROUTER_MODEL, finding candidates, the turn model and the summary all use Claude Haiku 5.5', async () => {
  const m = 'anthropic/claude-haiku-5.5';
  assert.deepEqual(await modelsSent(), { candidates: m, turns: m, summary: m });
});

test('setting OPENROUTER_MODEL once changes the model of all three steps', async () => {
  process.env.OPENROUTER_MODEL = 'test/one-model';
  assert.deepEqual(await modelsSent(), {
    candidates: 'test/one-model',
    turns: 'test/one-model',
    summary: 'test/one-model',
  });
});
