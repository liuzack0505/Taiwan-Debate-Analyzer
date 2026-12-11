// 把一輪發言切成單位：送給模型的內容、檢查結果、重問一次、退回「一句一個單位」
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildSplitMessages,
  canSplit,
  DEFAULT_SPLIT_MODEL,
  splitModel,
  splitTurn,
  splitTurns,
  validateSplit,
  type SplitTurn,
} from '#lib/server/unit-split.ts';
import { textOf, usingModel } from '../helpers/model.ts';
import { ModelCallError } from '#lib/server/model-call.ts';
import { buildSentences } from '#lib/rule/segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';

// 把一段文字切成像雲端辨識那樣的 cue：每個標點後面切
const toCues = (text: string, from = 0): Cue[] =>
  text
    .replace(/\n/g, '')
    .split(/(?<=[，。？！、；：])/)
    .filter((t) => t.trim())
    .map((t, k) => ({ start: from + k, end: from + k + 1, text: t }));

import { handUnits, turnText } from '../helpers/debate.ts';
// 人工切的單位 → 每個單位開頭的 cue 編號（人工的切點都在標點後面，所以剛好落在 cue 的邊界）
function handStarts(row: number, cues: Cue[]): number[] {
  const starts: number[] = [];
  let pos = 0;
  const cueAt = new Map<number, number>();
  cues.forEach((c, i) => (cueAt.set(pos, i), (pos += c.text.length)));
  let at = 0;
  for (const u of handUnits(row)) {
    const i = cueAt.get(at);
    assert.ok(i !== undefined, `第 ${row} 輪的人工切點不在 cue 的邊界`);
    starts.push(i);
    at += u.replace(/\n/g, '').length;
  }
  return starts;
}
const ranges = (starts: number[], n: number) => starts.map((s, k) => [s, (starts[k + 1] ?? n) - 1]);

const one = (cues: Cue[]): SplitTurn => ({ speaker: 'c1', cues: cues.map((_, i) => i), sentenceStarts: [0] });

test('turns are runs of one speaker; skipped content is left out; sentence starts are kept for the fallback', () => {
  const cues = toCues('第一句很長的說明在這裡。第二句也是很長的說明，對不對呢？好。');
  const who = cues.map((_, i) => (i < 3 ? 'c1' : 'trimmed'));
  const turns = splitTurns(cues, who);
  assert.equal(turns.length, 1);
  assert.deepEqual(turns[0].cues, [0, 1, 2]);
  assert.deepEqual(turns[0].sentenceStarts, [0, 1]);
});

test('the request numbers each piece, states the one-thing and facet rules, and asks for cue ranges only', () => {
  const cues = toCues(turnText(52));
  const [sys, user] = buildSplitMessages(one(cues), cues, 'TVBS 提問人');
  assert.match(sys.content, /只做一件事/);
  assert.match(sys.content, /只有在回答的人可以只回答其中一部分、跳過其他部分時/);
  assert.match(sys.content, /不能改任何文字/);
  assert.match(user.content, /^0\|各位觀眾大家好。$/m);
  assert.match(user.content, new RegExp(`共 ${cues.length} 段`));
});

test('the hand splits of the media questions pass the check: one unit with facets, and four separate asks', () => {
  for (const [row, n] of [
    [52, 2],
    [55, 4],
  ]) {
    const cues = toCues(turnText(row));
    const starts = handStarts(row, cues);
    assert.equal(starts.length, n);
    assert.deepEqual(validateSplit({ units: ranges(starts, cues.length) }, one(cues)), starts);
    const units = buildSentences(
      cues,
      cues.map(() => 'mod'),
      { version: 4, groups: starts },
    );
    assert.equal(units.length, n, `第 ${row} 輪`);
  }
});

test('the check refuses gaps, overlaps, a wrong end and pieces of another turn', () => {
  const t: SplitTurn = { speaker: 'c1', cues: [3, 4, 5, 6], sentenceStarts: [3] };
  assert.deepEqual(
    validateSplit(
      {
        units: [
          [3, 4],
          [5, 6],
        ],
      },
      t,
    ),
    [3, 5],
  );
  for (const bad of [
    {},
    { units: [] },
    {
      units: [
        [3, 4],
        [6, 6],
      ],
    },
    {
      units: [
        [3, 5],
        [5, 6],
      ],
    },
    { units: [[3, 5]] },
    { units: [[3, 9]] },
    { units: [[4, 6]] },
    { units: [['3', 6]] },
  ])
    assert.throws(() => validateSplit(bad, t));
});

test('an invalid split is asked again with the reason; a valid second answer is used', async () => {
  const cues = toCues('第一個重點講得很清楚。第二個重點也講得很清楚。');
  const sent: string[] = [];
  let n = 0;
  const assistant: string[] = [];
  const r = await usingModel(
    (messages) => {
      sent.push(textOf(messages.at(-1)!));
      if (messages.at(-2)?.role === 'assistant') assistant.push(textOf(messages.at(-2)!));
      return { content: ++n === 1 ? '{"units":[[0,0]]}' : '{"units":[[0,0],[1,1]]}', usage: { cost: 0.002 } };
    },
    () => splitTurn(one(cues), cues, '1號 甲'),
  );
  assert.deepEqual(r, { starts: [0, 1], fallback: false, cost: 0.004 });
  // 重問時把模型的錯答案和原因一起送回去
  assert.deepEqual(assistant, ['{"units":[[0,0]]}']);
  assert.match(sent[1], /這個回答有問題.*\n最後一個單位要在第 1 段結束/s);
});

test('still invalid after the retry, or a failing model, falls back to one unit per sentence', async () => {
  const cues = toCues('第一個重點講得很清楚，而且有細節。第二個重點也講得很清楚。');
  const t: SplitTurn = { speaker: 'c1', cues: [0, 1, 2], sentenceStarts: [0, 2] };
  assert.deepEqual(
    await usingModel(
      () => 'sorry',
      () => splitTurn(t, cues, '甲'),
    ),
    { starts: [0, 2], fallback: true, cost: 0 },
  );
  let calls = 0;
  const down = async () => {
    calls++;
    throw new ModelCallError('無法連到 OpenRouter');
  };
  assert.deepEqual(await usingModel(down, () => splitTurn(t, cues, '甲')), { starts: [0, 2], fallback: true, cost: 0 });
  assert.equal(calls, 1); // 連線問題不重問
});

test('a one-piece turn is not sent', async () => {
  const cues = toCues('只有一段。');
  let calls = 0;
  const r = await usingModel(
    () => {
      calls++;
      return '';
    },
    () => splitTurn(one(cues), cues, '甲'),
  );
  assert.deepEqual(r, { starts: [0], fallback: false, cost: 0 });
  assert.equal(calls, 0);
});

test('mock mode or no OpenRouter key: the unit step does not split with the model, whatever the Jev key', () => {
  const before = { MOCK: process.env.MOCK, OR: process.env.OPENROUTER_API_KEY, JEV: process.env.TYPESAFE_API_KEY };
  try {
    delete process.env.TYPESAFE_API_KEY;
    process.env.OPENROUTER_API_KEY = 'k';
    delete process.env.MOCK;
    assert.equal(canSplit(), true, 'the Jev key is not needed');
    process.env.MOCK = '1';
    assert.equal(canSplit(), false);
    delete process.env.MOCK;
    delete process.env.OPENROUTER_API_KEY;
    assert.equal(canSplit(), false);
  } finally {
    for (const [k, v] of [
      ['MOCK', before.MOCK],
      ['OPENROUTER_API_KEY', before.OR],
      ['TYPESAFE_API_KEY', before.JEV],
    ] as const)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});

test('the splitter asks Claude Haiku 5.5 unless SPLIT_MODEL says otherwise; the text model (OPENROUTER_MODEL) does not change it', async () => {
  const cues = toCues('第一個重點講得很清楚。第二個重點也講得很清楚。');
  const used: (string | undefined)[] = [];
  const fake = (_: unknown, o: { model?: string }) => (used.push(o.model), '{"units":[[0,1]]}');
  const saved = { split: process.env.SPLIT_MODEL, text: process.env.OPENROUTER_MODEL };
  try {
    delete process.env.SPLIT_MODEL;
    process.env.OPENROUTER_MODEL = 'test/text-model';
    assert.equal(DEFAULT_SPLIT_MODEL, 'anthropic/claude-haiku-5.5');
    assert.equal(splitModel(), 'anthropic/claude-haiku-5.5');
    await usingModel(fake, () => splitTurn(one(cues), cues, '甲'));
    process.env.SPLIT_MODEL = 'test/split-model';
    await usingModel(fake, () => splitTurn(one(cues), cues, '甲'));
    assert.deepEqual(used, ['anthropic/claude-haiku-5.5', 'test/split-model']);
  } finally {
    for (const [k, v] of [
      ['SPLIT_MODEL', saved.split],
      ['OPENROUTER_MODEL', saved.text],
    ] as const)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});
