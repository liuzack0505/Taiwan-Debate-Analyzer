// 把一輪發言切成單位：送給模型的內容、檢查結果、重問一次、退回「一句一個單位」
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildSplitMessages, DEFAULT_SPLIT_MODEL, splitAll, splitModel, splitTurn, splitTurns, validateSplit, type SplitTurn } from '../src/lib/server/unit-split.ts';
import { SpeakerError } from '../src/lib/server/speakers.ts';
import { buildSentences } from '../src/lib/shared/segment.ts';
import type { Cue } from '../src/lib/shared/types.ts';

// 把一段文字切成像雲端辨識那樣的 cue：每個標點後面切
const toCues = (text: string, from = 0): Cue[] =>
  text
    .replace(/\n/g, '')
    .split(/(?<=[，。？！、；：])/)
    .filter((t) => t.trim())
    .map((t, k) => ({ start: from + k, end: from + k + 1, text: t }));

import { handUnits, turnText } from './helpers/debate.ts';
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
    const units = buildSentences(cues, cues.map(() => 'mod'), { version: 4, groups: starts });
    assert.equal(units.length, n, `第 ${row} 輪`);
  }
});

test('the check refuses gaps, overlaps, a wrong end and pieces of another turn', () => {
  const t: SplitTurn = { speaker: 'c1', cues: [3, 4, 5, 6], sentenceStarts: [3] };
  assert.deepEqual(validateSplit({ units: [[3, 4], [5, 6]] }, t), [3, 5]);
  for (const bad of [{}, { units: [] }, { units: [[3, 4], [6, 6]] }, { units: [[3, 5], [5, 6]] }, { units: [[3, 5]] }, { units: [[3, 9]] }, { units: [[4, 6]] }, { units: [['3', 6]] }])
    assert.throws(() => validateSplit(bad, t));
});

test('an invalid split is asked again with the reason; a valid second answer is used', async () => {
  const cues = toCues('第一個重點講得很清楚。第二個重點也講得很清楚。');
  const sent: string[] = [];
  let n = 0;
  const chatFn = async (messages: { content: string }[]) => {
    sent.push(messages.at(-1)!.content);
    return ++n === 1 ? '{"units":[[0,0]]}' : '{"units":[[0,0],[1,1]]}';
  };
  const r = await splitTurn(one(cues), cues, '1號 甲', { chatFn });
  assert.deepEqual(r, { starts: [0, 1], fallback: false });
  assert.match(sent[1], /上一個回應無法使用：最後一個單位要在第 1 段結束/);
});

test('still invalid after the retry, or a failing model, falls back to one unit per sentence', async () => {
  const cues = toCues('第一個重點講得很清楚，而且有細節。第二個重點也講得很清楚。');
  const t: SplitTurn = { speaker: 'c1', cues: [0, 1, 2], sentenceStarts: [0, 2] };
  assert.deepEqual(await splitTurn(t, cues, '甲', { chatFn: async () => 'sorry' }), { starts: [0, 2], fallback: true });
  let calls = 0;
  const down = async () => {
    calls++;
    throw new SpeakerError('無法連到 OpenRouter');
  };
  assert.deepEqual(await splitTurn(t, cues, '甲', { chatFn: down }), { starts: [0, 2], fallback: true });
  assert.equal(calls, 1); // 連線問題不重問
});

test('a one-piece turn is not sent', async () => {
  const cues = toCues('只有一段。');
  let calls = 0;
  const r = await splitTurn(one(cues), cues, '甲', {
    chatFn: async () => {
      calls++;
      return '';
    },
  });
  assert.deepEqual(r, { starts: [0], fallback: false });
  assert.equal(calls, 0);
});

test('mock mode or no key: every turn uses the fallback, and the count says so', async () => {
  const before = { MOCK: process.env.MOCK };
  process.env.MOCK = '1';
  try {
    const cues = toCues('第一個重點講得很清楚。第二個重點也講得很清楚。這是另一位講者的話。');
    const r = await splitAll(cues, ['c1', 'c1', 'c2'], () => '甲');
    assert.deepEqual(r.groups, [0, 1, 2]);
    assert.deepEqual([r.turns, r.fallback, r.model], [1, 1, null]);
  } finally {
    if (before.MOCK === undefined) delete process.env.MOCK;
    else process.env.MOCK = before.MOCK;
  }
});

test('the splitter asks Claude Haiku 5.5 unless SPLIT_MODEL says otherwise; the text model (OPENROUTER_MODEL) does not change it', async () => {
  const cues = toCues('第一個重點講得很清楚。第二個重點也講得很清楚。');
  const used: (string | undefined)[] = [];
  const chatFn = async (_: unknown, o: { model?: string }) => (used.push(o.model), '{"units":[[0,1]]}');
  const saved = { split: process.env.SPLIT_MODEL, text: process.env.OPENROUTER_MODEL };
  try {
    delete process.env.SPLIT_MODEL;
    process.env.OPENROUTER_MODEL = 'test/text-model';
    assert.equal(DEFAULT_SPLIT_MODEL, 'anthropic/claude-haiku-5.5');
    assert.equal(splitModel(), 'anthropic/claude-haiku-5.5');
    await splitTurn(one(cues), cues, '甲', { chatFn });
    process.env.SPLIT_MODEL = 'test/split-model';
    await splitTurn(one(cues), cues, '甲', { chatFn });
    assert.deepEqual(used, ['anthropic/claude-haiku-5.5', 'test/split-model']);
  } finally {
    for (const [k, v] of [['SPLIT_MODEL', saved.split], ['OPENROUTER_MODEL', saved.text]] as const) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});
