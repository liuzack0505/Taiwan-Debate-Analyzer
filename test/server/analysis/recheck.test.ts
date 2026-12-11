// 複查低信心（src/lib/server/analysis/recheck.ts）：問哪些欄位、請求、檢查、重問一次、留下通過的部分、答案放進欄位
import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Label } from '#lib/definition/type/unit.ts';
import { buildClassifyQuestions } from '#lib/server/analysis/questions.ts';
import {
  applyLabelRecheck,
  buildRecheckMessages,
  lowFields,
  RECHECK_REQUEST,
  RECHECK_SYSTEM,
  recheckBatch,
  validateRecheck,
  type RecheckItem,
} from '#lib/server/analysis/recheck.ts';
import { ModelCallError } from '#lib/server/model-call.ts';
import { usingModel } from '../../helpers/model.ts';

const label = (over: Partial<Label> = {}): Label => ({
  id: 's1',
  function: 'attack',
  functionConfidence: 0.97,
  functionProbs: {},
  topic: 'character',
  topicConfidence: 0.49,
  target: 'c1',
  targetConfidence: 0.85,
  defenseType: 'counter_attack',
  defenseConfidence: 0.93,
  ...over,
});
const cands = [
  { id: 'c1', label: '1號 甲' },
  { id: 'c2', label: '2號 乙' },
];

test('only the fields below the threshold are asked, and only once', () => {
  assert.deepEqual(
    lowFields(label(), 0.5).map((f) => f.qid),
    ['topic'],
  );
  assert.deepEqual(
    lowFields(label({ targetConfidence: 0.1, functionConfidence: 0.3 }), 0.5).map((f) => f.qid),
    ['function', 'topic', 'target'],
  );
  assert.deepEqual(lowFields(label({ recheck: { topic: 'policy' } }), 0.5), []); // 問過了（答案一樣也算）
  assert.deepEqual(lowFields(label(), 0), []);
});

const items = (): RecheckItem[] => [
  {
    id: 's1',
    state: { sentence: 'x' },
    questions: {
      function: buildClassifyQuestions('c2', cands).function,
      topic: buildClassifyQuestions('c2', cands).topic,
    },
  },
  {
    id: 's2',
    state: { sentence: 'y' },
    questions: {
      target: buildClassifyQuestions('c1', cands).target,
      defense_type: buildClassifyQuestions('c1', cands).defense_type,
    },
  },
];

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
  const ok = validateRecheck(
    {
      items: [
        { id: 's1', answers: { function: 'defense', topic: 'policy' } },
        { id: 's2', answers: { target: 'c2', defense_type: 'denial' } },
      ],
    },
    items(),
  );
  assert.deepEqual(ok.errors, []);
  const bad = validateRecheck(
    {
      items: [
        { id: 's1', answers: { function: 'maybe', topic: 'policy' } },
        { id: 's1', answers: {} },
        { id: 'zz', answers: {} },
      ],
    },
    items(),
  );
  assert.deepEqual(bad.answers.get('s1'), { topic: 'policy' });
  assert.equal(bad.errors.length, 4); // maybe 不是選項、s1 出現兩次、zz 不在這批、少了 s2
  assert.deepEqual(validateRecheck({}, items()).errors, ['沒有 items 陣列']);
});

test('a bad answer is asked once more with the problems; passing fields of both answers are kept; a field that still fails has no answer', async () => {
  const sent: unknown[][] = [];
  let n = 0;
  const chatFn = async (messages: unknown[]) => {
    sent.push(messages);
    n++;
    const content =
      n === 1
        ? {
            items: [
              { id: 's1', answers: { function: 'maybe', topic: 'policy' } },
              { id: 's2', answers: { target: 'c2', defense_type: 'denial' } },
            ],
          }
        : {
            items: [
              { id: 's1', answers: { function: 'maybe', topic: 'policy' } },
              { id: 's2', answers: { target: 'c2', defense_type: 'denial' } },
            ],
          };
    return { content: JSON.stringify(content), usage: { cost: 0.01 } };
  };
  const r = await usingModel(chatFn as never, () => recheckBatch(items(), 't', { model: 'm' }));
  assert.equal(r.requests, 2);
  assert.equal(r.cost, 0.02);
  assert.equal(sent.length, 2);
  assert.match((sent[1].at(-1) as { content: string }).content, /不是選項/);
  assert.deepEqual(r.answers.get('s1'), { topic: 'policy' }); // function 沒有答案：留著 Jev 的
  assert.ok(r.errors.length > 0);
});

test('a network error stops the batch and is not swallowed', async () => {
  await assert.rejects(
    usingModel(
      () => {
        throw new ModelCallError('斷線');
      },
      () => recheckBatch(items(), 't', { model: 'm' }),
    ),
    /斷線/,
  );
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    usingModel(
      () => '{}',
      () => recheckBatch(items(), 't', { signal: ac.signal, model: 'm' }),
    ),
    /已取消/,
  );
});

test('the new answer replaces the field; the answer of Jev is kept; the confidence stays; the same value counts as asked', () => {
  const l = applyLabelRecheck(label({ functionConfidence: 0.1 }), { function: 'defense', topic: 'character' });
  assert.equal(l.function, 'defense');
  assert.equal(l.topic, 'character');
  assert.deepEqual(l.recheck, { function: 'attack', topic: 'character' });
  assert.equal(l.functionConfidence, 0.1);
  assert.deepEqual(lowFields(l, 0.5), []); // 都問過了
});
