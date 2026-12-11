// 說話者辨識 → 說話段和換人點：純函式，不呼叫模型。名字由講者模型給（這裡直接給答案）
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { marksFromTurns, voiceTurns, type TurnName } from '#lib/server/speakers/voices.ts';
import type { Cue, VoiceSegment } from '#lib/definition/type/cue.ts';
import { tvbs } from '../../helpers/debate.ts';

// 每 2 秒一個 cue
const cuesFor = (seconds: number): Cue[] =>
  Array.from({ length: Math.ceil(seconds / 2) }, (_, i) => ({ start: i * 2, end: i * 2 + 2, text: `第${i}句。` }));
const v = (piece: number, voice: number, start: number, end: number, text: string): VoiceSegment => ({
  piece,
  voice,
  start,
  end,
  text,
});
const n = (speaker: string | null, kind: TurnName['kind'] = null): TurnName => ({ speaker, kind });

test('voice turns: fillers dropped, one label in one piece joined, a new turn at every label change and every piece border', () => {
  const turns = voiceTurns([
    v(0, 0, 0, 20, '各位好，我的政見是這樣的。'),
    v(0, 1, 20.1, 20.3, '嗯，'), // 太短：不算
    v(0, 0, 20.5, 40, '第二點是住宅。'),
    v(0, 1, 41, 50, '好，請蔣萬安先生回答。'),
    v(1, 1, 120, 130, '第二段的同一個編號是新的說話段。'),
  ]);
  assert.deepEqual(
    turns.map((t) => [t.piece, t.voice, t.start, t.end]),
    [
      [0, 0, 0, 40],
      [0, 1, 41, 50],
      [1, 1, 120, 130],
    ],
  );
  assert.equal(turns[0].text, '各位好，我的政見是這樣的。第二點是住宅。');
  assert.deepEqual(voiceTurns(undefined), []);
});

test('on the TVBS debate the voice turns cover every piece in time order', () => {
  const turns = voiceTurns(tvbs.voices);
  assert.ok(turns.length > 90 && turns.length < 250, `${turns.length} voice turns`);
  assert.ok(turns.every((t, i) => i === 0 || t.start >= turns[i - 1].start));
  assert.equal(new Set(turns.map((t) => t.piece)).size, new Set(tvbs.voices.map((x) => x.piece)).size);
});

test('named turns: a turn point on the closest cue; the same speaker joins; unknown speakers need a choice; a first host turn needs no mark', () => {
  const turns = voiceTurns([
    v(0, 0, 0, 3.8, '歡迎收看辯論會，請沈伯洋先生先行申論。'),
    v(0, 1, 4.1, 30, '各位好，我的政見是這樣的。'),
    v(1, 0, 30.2, 50, '第二點是住宅。'),
    v(1, 1, 51, 55, '好，媒體提問時間。'),
    v(1, 2, 55.5, 70, '兩位候選人好，我想問的是交通。'),
  ]);
  const { marks, kinds } = marksFromTurns({
    turns,
    names: [
      n('mod', 'statement'),
      n('c1', 'statement'),
      n('c1', 'statement'),
      n('mod', 'question'),
      n(null, 'question'),
    ],
    cues: cuesFor(80),
  });
  assert.deepEqual(marks, [
    { cue: 2, speaker: 'c1', suggested: true },
    { cue: 25, speaker: 'mod', suggested: true }, // 51 秒：50 秒和 52 秒的 cue 一樣近，取前面的
    { cue: 28, speaker: 'other', suggested: true, unknown: true },
  ]);
  assert.deepEqual(
    [...kinds],
    [
      [0, 'statement'],
      [2, 'statement'],
      [25, 'question'],
      [28, 'question'],
    ],
  );
});

test('a first turn that is not the host is a mark at its cue; nothing gives nothing', () => {
  const turns = voiceTurns([v(0, 0, 0, 10, '各位好，我是沈伯洋。')]);
  assert.deepEqual(marksFromTurns({ turns, names: [n('c1')], cues: cuesFor(20) }).marks, [
    { cue: 0, speaker: 'c1', suggested: true },
  ]);
  assert.deepEqual(marksFromTurns({ turns: [], names: [], cues: cuesFor(20) }).marks, []);
});
