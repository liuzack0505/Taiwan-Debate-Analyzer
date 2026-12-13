import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import {
  askChecked,
  chatFull,
  FIX_PROMPT,
  mockMode,
  ModelCallError,
  modelsOn,
  setModelAdapter,
} from '#lib/server/model-call.ts';
import { canClassify, isMock } from '#lib/server/analysis/jev.ts';
import { fakeModel, textOf } from '../helpers/model.ts';

const env = { ...process.env };
let restore = () => {};
afterEach(() => {
  restore();
  for (const k of ['MOCK', 'OPENROUTER_API_KEY', 'TYPESAFE_API_KEY'])
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
});
const base = [{ role: 'user' as const, content: '問題' }];
const needsOk = (json: { ok?: boolean; n?: number }) => ({
  value: json.n ?? null,
  errors: json.ok ? [] : ['ok 要是 true'],
});

test('the fake adapter gets the messages; restore puts OpenRouter back', async () => {
  const f = fakeModel(() => '{"ok":true,"n":1}');
  const r = await askChecked({ messages: base, check: needsOk, model: 'm/x' });
  assert.deepEqual(r, { value: 1, errors: [], requests: 1, cost: 0 });
  assert.equal(f.calls[0].opts.model, 'm/x');
  assert.equal(textOf(f.calls[0].messages[0]), '問題');
  f.restore();
  delete process.env.OPENROUTER_API_KEY;
  await assert.rejects(
    askChecked({ messages: base, check: needsOk }),
    (e: Error & { status?: number }) => e instanceof ModelCallError && e.status === 503,
  );
});

test('a bad answer is sent back with the reasons; the last value is kept; costs are summed', async () => {
  const answers = ['不是 json', '{"ok":false,"n":2}', '{"ok":false}'];
  const f = fakeModel((_m, _o, k) => ({ content: answers[k], usage: { cost: 0.001 } }));
  restore = f.restore;
  const r = await askChecked({ messages: base, check: needsOk, retries: 2 });
  assert.equal(r.requests, 3);
  assert.equal(r.value, 2, 'the last answer that gave a value');
  assert.deepEqual(r.errors, ['ok 要是 true']);
  assert.ok(Math.abs(r.cost - 0.003) < 1e-9);
  const second = f.calls[1].messages;
  assert.equal(second.length, 3);
  assert.equal(second[1].role, 'assistant');
  assert.equal(textOf(second[1]), '不是 json');
  assert.ok(textOf(second[2]).startsWith(FIX_PROMPT));
  assert.match(textOf(second[2]), /不是 JSON/);
  assert.equal(f.calls[2].messages.length, 3);
  assert.equal(textOf(f.calls[2].messages[1]), '{"ok":false,"n":2}');
});

test('a good first answer sends one request; a check that throws counts as a bad answer', async () => {
  let f = fakeModel(() => '{"ok":true}');
  await askChecked({ messages: base, check: needsOk, retries: 3 });
  assert.equal(f.calls.length, 1);
  f.restore();
  f = fakeModel(() => '{"ok":true}');
  restore = f.restore;
  const r = await askChecked({
    messages: base,
    retries: 1,
    check: () => {
      throw new Error('少了 units');
    },
  });
  assert.deepEqual([r.requests, r.errors], [2, ['少了 units']]);
});

test('a failed request is not asked again as a bad answer', async () => {
  const f = fakeModel(() => {
    throw new ModelCallError('OpenRouter 回傳 401');
  });
  restore = f.restore;
  await assert.rejects(askChecked({ messages: base, check: needsOk, retries: 3 }), /401/);
  assert.equal(f.calls.length, 1);
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(askChecked({ messages: base, check: needsOk, signal: ac.signal }), /已取消/);
});

test('the OpenRouter adapter always asks for the cost', async () => {
  process.env.OPENROUTER_API_KEY = 'k';
  let sent: Record<string, unknown> = {};
  const fetchImpl = async (_u: string, init: { body: string }) => (
    (sent = JSON.parse(init.body)),
    { ok: true, json: async () => ({ choices: [{ message: { content: 'x' } }], usage: { cost: 0.5 } }) }
  );
  const r = await chatFull(base, { fetchImpl });
  assert.deepEqual(sent.usage, { include: true });
  assert.equal(r.usage.cost, 0.5);
  restore = setModelAdapter(async () => ({ content: '{"ok":true}', usage: {} }));
});

test('which settings turn the requests on: MOCK=1 turns everything off; without the Jev key the classification cannot start', () => {
  const cases: [
    mock: boolean,
    openrouter: boolean,
    jev: boolean,
    modelsOn: boolean,
    isMock: boolean,
    canClassify: boolean,
  ][] = [
    [false, true, true, true, false, true],
    [false, true, false, true, false, false],
    [false, false, true, false, false, true],
    [false, false, false, false, false, false],
    [true, true, true, false, true, true],
    [true, false, false, false, true, true],
  ];
  for (const [mock, or, jev, on, km, can] of cases) {
    if (mock) process.env.MOCK = '1';
    else delete process.env.MOCK;
    if (or) process.env.OPENROUTER_API_KEY = 'k';
    else delete process.env.OPENROUTER_API_KEY;
    if (jev) process.env.TYPESAFE_API_KEY = 'k';
    else delete process.env.TYPESAFE_API_KEY;
    assert.deepEqual(
      [mockMode(), modelsOn(), isMock(), canClassify(false)],
      [mock, on, km, can],
      JSON.stringify({ mock, or, jev }),
    );
  }
});
