// 講者模型：每個說話段的講者和段落種類。模型呼叫換成假的；沒有金鑰或模擬模式不送請求
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'vitest';
import { DEFAULT_MODEL, modelName, ModelCallError, type ChatInput } from '#lib/server/model-call.ts';
import { textOf, usingModel } from '../../helpers/model.ts';
import {
  buildTurnMessages,
  nameTurns,
  suggestTurns,
  TURN_BATCH,
  validateNames,
} from '#lib/server/speakers/turn-names.ts';
import { voiceTurns, type VoiceTurn } from '#lib/server/speakers/voices.ts';
import { tvbs } from '../../helpers/debate.ts';

const cands = [
  { id: 'c1', name: '沈伯洋' },
  { id: 'c2', name: '蔣萬安' },
];
const vt = (k: number, text: string, piece = 0, voice = k % 2): VoiceTurn => ({
  piece,
  voice,
  start: k * 10,
  end: k * 10 + 9,
  text,
});
const keys = ['MOCK', 'TYPESAFE_API_KEY', 'OPENROUTER_API_KEY', 'OPENROUTER_MODEL'] as const;
let saved: Record<string, string | undefined>;
beforeEach(() => {
  saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  delete process.env.MOCK;
  delete process.env.OPENROUTER_MODEL;
  process.env.TYPESAFE_API_KEY = 'x';
  process.env.OPENROUTER_API_KEY = 'x';
});
afterEach(() => {
  for (const k of keys) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
});

test('the prompt names the speakers, the kinds, the moderator, the description, and numbers every voice turn with its piece and label', () => {
  const batch = [vt(3, '好，請沈伯陽先生回答，請開始。'), vt(4, '我覺得這個問題很重要。', 1, 0)];
  const [system, user] = buildTurnMessages({
    batch,
    from: 3,
    context: [vt(2, '前一段的話。')],
    candidates: cands,
    moderator: '黃星樺',
    description: '2026 臺北市長辯論會',
  });
  for (const s of ['c1：沈伯洋', 'c2：蔣萬安', 'mod：', 'other：', 'statement', 'question', 'cross', '{"turns"'])
    assert.ok(system.content.includes(s), s);
  assert.ok(user.content.includes('主持人：黃星樺'));
  assert.ok(user.content.includes('2026 臺北市長辯論會'));
  assert.ok(user.content.includes('2|0:20|第0段音訊-說話者0|前一段的話。'), '前文用自己的編號');
  assert.ok(user.content.includes('3|0:30|第0段音訊-說話者1|好，請沈伯陽先生回答'));
  assert.ok(user.content.includes('4|0:40|第1段音訊-說話者0|'));
  const long = buildTurnMessages({
    batch: [vt(0, '甲'.repeat(1000))],
    from: 0,
    context: [],
    candidates: cands,
    moderator: null,
  })[1].content;
  assert.ok(!long.includes('甲'.repeat(301)), '太長的說話段只送頭尾');
});

test('answers: unknown speakers and kinds become null; missing numbers are null; no usable entry is an error', () => {
  const raw = {
    turns: [
      { n: 3, speaker: 'mod', kind: 'question' },
      { n: 4, speaker: 'c9', kind: 'debate' },
      { n: 6, speaker: 'c1', kind: 'cross' },
    ],
  };
  assert.deepEqual(validateNames(raw, [3, 4, 5], ['c1', 'c2']), [
    { speaker: 'mod', kind: 'question' },
    { speaker: null, kind: null },
    { speaker: null, kind: null },
  ]);
  assert.throws(() => validateNames({}, [3], ['c1']), /turns/);
  assert.throws(() => validateNames({ turns: [{ n: 9, speaker: 'c1' }] }, [3], ['c1']), /編號/);
});

test('every voice turn is asked once, in batches; a bad answer is asked again; a failed batch leaves its turns unknown', async () => {
  const turns = Array.from({ length: TURN_BATCH + 3 }, (_, k) => vt(k, `第${k}段的話。`));
  const calls: ChatInput[][] = [];
  const chatFn = async (messages: ChatInput[], { model }: { model?: string }) => {
    calls.push(messages);
    assert.equal(model, DEFAULT_MODEL);
    assert.equal(model, 'anthropic/claude-haiku-5.5');
    const nums = [
      ...textOf(messages[1])
        .split('要判斷的說話段')[1]
        .matchAll(/^(\d+)\|/gm),
    ].map((m) => Number(m[1]));
    if (nums[0] === 0)
      return messages.length === 2
        ? { content: 'not json', usage: { cost: 0.001 } }
        : {
            content: JSON.stringify({
              turns: nums.map((n) => ({ n, speaker: n % 2 ? 'c1' : 'mod', kind: 'statement' })),
            }),
            usage: { cost: 0.001 },
          };
    throw new ModelCallError('連不上 OpenRouter');
  };
  const progress: string[] = [];
  const out = await usingModel(chatFn, () =>
    nameTurns({ turns, candidates: cands, moderator: null, onProgress: (d, t) => void progress.push(`${d}/${t}`) }),
  );
  assert.equal(out.names.length, turns.length);
  assert.deepEqual(out.names.slice(0, 2), [
    { speaker: 'mod', kind: 'statement' },
    { speaker: 'c1', kind: 'statement' },
  ]);
  assert.ok(
    out.names.slice(TURN_BATCH).every((n) => n.speaker === null),
    'the failed batch is unknown',
  );
  assert.equal(out.failed, 1);
  assert.equal(calls.length, 3); // 第一批問了兩次（第一次不是 JSON），第二批一次（網路問題不重問）
  const again = calls.find((m) => m.length > 2)!; // 重問時帶著錯的答案
  assert.equal(again[2].role, 'assistant');
  assert.equal(textOf(again[2]), 'not json');
  assert.ok(Math.abs(out.cost - 0.002) < 1e-9);
  assert.ok(
    textOf(calls.find((m) => textOf(m[1]).includes(`\n${TURN_BATCH}|`))![1]).includes('前文'),
    'the second batch has context',
  );
  assert.deepEqual(progress.at(-1), '2/2');
});

test('with no key, or in mock mode, nothing is sent and every turn is unknown; OPENROUTER_MODEL picks the model', async () => {
  const turns = [vt(0, '各位好。'), vt(1, '我是沈伯洋。')];
  const noRequest = () => assert.fail('no request');
  delete process.env.OPENROUTER_API_KEY;
  assert.deepEqual(
    (await usingModel(noRequest, () => nameTurns({ turns, candidates: cands, moderator: null }))).names,
    [
      { speaker: null, kind: null },
      { speaker: null, kind: null },
    ],
  );
  process.env.OPENROUTER_API_KEY = 'x';
  process.env.MOCK = '1';
  assert.equal(
    (await usingModel(noRequest, () => nameTurns({ turns, candidates: cands, moderator: null }))).model,
    null,
  );
  process.env.OPENROUTER_MODEL = 'x/y';
  assert.equal(modelName(), 'x/y');
});

test('suggestions on the TVBS voices with no key: every voice turn is an unknown turn point; no voices give nothing', async () => {
  delete process.env.OPENROUTER_API_KEY;
  const cues = Array.from({ length: 3850 }, (_, i) => ({ start: i * 2, end: i * 2 + 2, text: '。' }));
  const { marks, kinds } = await suggestTurns({ voices: tvbs.voices, cues, candidates: cands, moderator: '黃星樺' });
  assert.ok(marks.length > 80, `${marks.length}`);
  assert.ok(marks.every((m) => m.unknown && m.suggested && m.speaker === 'other'));
  assert.ok(marks.length <= voiceTurns(tvbs.voices).length);
  assert.equal(kinds.size, 0);
  assert.deepEqual(await suggestTurns({ voices: [], cues, candidates: cands }), {
    marks: [],
    kinds: new Map(),
    cost: 0,
  });
});
