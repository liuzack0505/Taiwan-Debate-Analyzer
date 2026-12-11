import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import {
  detectSilences,
  parseSilences,
  parseWav,
  planChunks,
  toWav,
  wavSeconds,
  wavSlice,
} from '#lib/server/transcript/cloud-asr.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'debate-cloud-asr-'));

// 16 kHz 單聲道 16-bit：parts 是 [秒數, 'tone' | 'quiet'] 的清單
function makeWav(parts: [number, string][]) {
  const rate = 16000;
  const samples = [];
  for (const [sec, kind] of parts)
    for (let i = 0; i < sec * rate; i++)
      samples.push(kind === 'tone' ? Math.round(12000 * Math.sin((2 * Math.PI * 440 * i) / rate)) : 0);
  const pcm = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => pcm.writeInt16LE(v, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

test('parseSilences reads ffmpeg silencedetect output and ignores a silence that never ends', () => {
  const log = [
    '[silencedetect @ 0000] silence_start: 12.5',
    '[silencedetect @ 0000] silence_end: 14.1 | silence_duration: 1.6',
    '[silencedetect @ 0000] silence_start: 30',
    '[silencedetect @ 0000] silence_end: 30.6 | silence_duration: 0.6',
    '[silencedetect @ 0000] silence_start: 99.9',
  ].join('\n');
  assert.deepEqual(parseSilences(log), [
    { start: 12.5, end: 14.1 },
    { start: 30, end: 30.6 },
  ]);
  assert.deepEqual(parseSilences(''), []);
});

test('planChunks cuts in a quiet point near the target and covers the whole audio', () => {
  // 目標 120 秒，附近 118.5–121.5 有一段靜音：切在它的中央 120
  const plan = planChunks([{ start: 118.5, end: 121.5 }], 200);
  assert.deepEqual(plan[0], { start: 0, end: 120 });
  assert.equal(plan.at(-1)!.end, 200);
  assert.ok(
    plan.every((c, i) => i === 0 || c.start === plan[i - 1].end),
    'chunks are consecutive',
  );
  // 靜音偏離目標 15 秒（在 ±20 內）也會被選上；偏離 25 秒不會
  assert.equal(planChunks([{ start: 134, end: 136 }], 300)[0].end, 135);
  assert.equal(planChunks([{ start: 144, end: 146 }], 300)[0].end, 120);
});

test('planChunks falls back to the target length without a quiet point, and keeps a short last chunk', () => {
  const plan = planChunks([], 500);
  assert.deepEqual(
    plan.map((c) => c.end),
    [120, 240, 360, 500],
  );
  // 剩下不到 目標 + 視窗 時不再切，最後一段可以比目標長一點
  assert.deepEqual(planChunks([], 135), [{ start: 0, end: 135 }]);
  assert.deepEqual(planChunks([], 30), [{ start: 0, end: 30 }]);
  // 靜音太靠近上一個切點不選
  assert.deepEqual(
    planChunks([{ start: 0, end: 0.5 }], 300).map((c) => c.end),
    [120, 240, 300],
  );
});

test('planChunks picks the quiet point nearest the target when there are several', () => {
  const silences = [
    { start: 105, end: 106 },
    { start: 123, end: 124 },
    { start: 138, end: 139 },
  ];
  assert.equal(planChunks(silences, 400)[0].end, 123.5);
});

test('wavSlice returns the right stretch with a rebuilt header', () => {
  const wav = makeWav([
    [3, 'tone'],
    [2, 'quiet'],
    [3, 'tone'],
  ]);
  assert.equal(Math.round(wavSeconds(wav)), 8);
  const part = wavSlice(wav, 2, 6);
  const info = parseWav(part);
  assert.deepEqual([info.channels, info.sampleRate, info.bits, info.dataOffset], [1, 16000, 16, 44]);
  assert.equal(wavSeconds(part), 4);
  // 切出來的第 1 秒是音調（原檔的 2–3 秒），第 2–3 秒是安靜
  const peak = (b: Buffer, sec: number) =>
    Math.max(...Array.from({ length: 160 }, (_, k) => Math.abs(b.readInt16LE(44 + (Math.round(sec * 16000) + k) * 2))));
  assert.ok(peak(part, 0.5) > 1000);
  assert.equal(peak(part, 1.5), 0);
  // 超出範圍時截在檔尾；空範圍是 0 秒
  assert.equal(wavSeconds(wavSlice(wav, 7, 20)), 1);
  assert.equal(wavSeconds(wavSlice(wav, 5, 5)), 0);
});

test('parseWav finds the data chunk after an extra chunk and rejects other files', () => {
  const wav = makeWav([[1, 'tone']]);
  const list = Buffer.from('LIST\x04\x00\x00\x00abcd', 'latin1');
  const withList = Buffer.concat([wav.subarray(0, 36), list, wav.subarray(36)]);
  const info = parseWav(withList);
  assert.equal(info.dataOffset, 36 + list.length + 8);
  assert.equal(info.dataLength, 32000);
  assert.throws(() => parseWav(Buffer.from('not a wav file at all')), /不是 wav/);
});

test('ffmpeg reads a sliced wav back at the right length and finds the quiet part', { timeout: 60000 }, async () => {
  const wav = makeWav([
    [3, 'tone'],
    [2, 'quiet'],
    [3, 'tone'],
  ]);
  const file = path.join(dir, 'in.wav');
  writeFileSync(file, wav);
  const silences = await detectSilences(file);
  assert.equal(silences.length, 1);
  assert.ok(Math.abs(silences[0].start - 3) < 0.1 && Math.abs(silences[0].end - 5) < 0.1, JSON.stringify(silences));

  const slice = path.join(dir, 'slice.wav');
  writeFileSync(slice, wavSlice(wav, 2, 6));
  const back = path.join(dir, 'back.wav');
  await toWav(slice, back);
  assert.ok(Math.abs(wavSeconds(readFileSync(back)) - 4) < 0.05);
});
