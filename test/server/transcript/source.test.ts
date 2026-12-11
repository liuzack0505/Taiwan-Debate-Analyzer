import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { mergeSources, normalizeMarks } from '#lib/server/transcript/source.ts';
import { parseReference } from '#lib/rule/segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';

const MARKS = '，。？！、；：';
// 把「文字（含標點）」做成雲端辨識的樣子：每個字 dt 秒，從 t0 開始
function cloudOf(text: string, t0 = 0, dt = 0.1) {
  const chars: { ch: string; start: number; end: number; mark: string }[] = [];
  let t = t0;
  for (const ch of text) {
    if (MARKS.includes(ch)) chars[chars.length - 1].mark += ch;
    else {
      chars.push({ ch, start: t, end: t + dt, mark: '' });
      t += dt;
    }
  }
  return { chars, breaks: new Set<number>() };
}
const near = (x: number, y: number, eps = 1e-6) => Math.abs(x - y) < eps;
const texts = (cues: Cue[]) => cues.map((c) => c.text);

test('no reference: the cues come from the cloud text, converted to Traditional, with its own times', () => {
  const { cues, via } = mergeSources(null, cloudOf('各位观众大家好，今天谈预算。'));
  assert.equal(via, 'cloud');
  assert.deepEqual(texts(cues), ['各位觀眾大家好，', '今天談預算。']);
  assert.ok(near(cues[0].start, 0) && near(cues[0].end, 0.7) && near(cues[1].start, 0.7) && near(cues[1].end, 1.2));
  // 空的對照逐字稿等於沒有
  assert.equal(mergeSources({ cues: null, text: '', hasTimestamps: false }, cloudOf('好。')).via, 'cloud');
});

test('reference without timestamps, with punctuation: the reference text and marks with the cloud times', () => {
  const ref = parseReference('各位觀眾大家好，今天談預算。');
  const { cues, via } = mergeSources(ref, cloudOf('各位观众大家好今天谈预算', 30));
  assert.equal(via, 'cloud+reference');
  assert.deepEqual(texts(cues), ['各位觀眾大家好，', '今天談預算。']);
  assert.ok(near(cues[0].start, 30) && near(cues[0].end, 30.7) && near(cues[1].end, 31.2));
});

test('reference with timestamps but no punctuation: the reference times and text, the cloud marks at the matching places', () => {
  const ref = parseReference('[00:10] 各位觀眾大家好今天談預算\n[00:14] 謝謝');
  const { cues, via } = mergeSources(ref, cloudOf('各位观众大家好，今天谈预算。谢谢。', 0));
  assert.equal(via, 'cloud+reference');
  assert.deepEqual(texts(cues), ['各位觀眾大家好，', '今天談預算。', '謝謝。']);
  // 第一個參考 cue 有 12 個字、10–14 秒：每個字 1/3 秒
  assert.ok(near(cues[0].start, 10) && near(cues[0].end, 10 + 7 / 3), JSON.stringify(cues[0]));
  assert.ok(near(cues[1].start, 10 + 7 / 3) && near(cues[1].end, 14));
  assert.equal(cues[2].start, 14);
});

test('reference with neither timestamps nor punctuation: text from the reference, times and marks from the cloud', () => {
  const ref = parseReference('各位觀眾大家好今天談預算');
  const { cues, via } = mergeSources(ref, cloudOf('各位观众大家好，今天谈预算。', 5));
  assert.equal(via, 'cloud+reference');
  assert.deepEqual(texts(cues), ['各位觀眾大家好，', '今天談預算。']);
  assert.ok(near(cues[0].start, 5) && near(cues[1].end, 6.2));
});

test('a complete reference needs no cloud: times from its cues, marks from its text, every cue end closes a cue', () => {
  const ref = parseReference('[00:00] 各位好，今天。\n[00:04] 談預算');
  const { cues, via } = mergeSources(ref, null);
  assert.equal(via, 'reference');
  assert.deepEqual(texts(cues), ['各位好，', '今天。', '談預算']);
  assert.ok(near(cues[0].start, 0) && near(cues[1].end, 4) && near(cues[2].start, 4));
  // 缺時間或標點又沒有雲端結果是呼叫錯誤
  assert.throws(() => mergeSources(parseReference('只有文字。'), null), /需要語音辨識/);
  assert.throws(() => mergeSources(null, null), /沒有逐字稿/);
});

test('a misheard word keeps the reference spelling and the surrounding times and marks still line up', () => {
  const ref = parseReference('獨裁和惡霸的經營底下，不僅弊病叢生。');
  const { cues } = mergeSources(ref, cloudOf('独裁和阿爸的经营底下，不仅弊病丛生。', 100));
  assert.deepEqual(texts(cues), ['獨裁和惡霸的經營底下，', '不僅弊病叢生。']);
  // 「不僅弊病叢生」從雲端的第 11 個字開始（100 + 10 × 0.1）
  assert.ok(near(cues[1].start, 101) && near(cues[1].end, 101.6));
});

test('text the video does not contain keeps interpolated times and does not shift the rest', () => {
  const before = '各位鄉親大家好今天來談一談去年的預算執行情形，';
  const extra = '這一段是主持人在鏡頭外唸的公告影片裡完全沒有說過。';
  const after = '接下來請候選人說明他的政見和做法。';
  const ref = parseReference(before + extra + after);
  const cloud = cloudOf('各位乡亲大家好今天来谈一谈去年的预算执行情形，接下来请候选人说明他的政见和做法。', 0);
  const { cues } = mergeSources(ref, cloud);
  assert.equal(texts(cues).join(''), before + extra + after);
  const afterCue = cues.find((c) => c.text.startsWith('接下來'))!;
  const cloudStart = cloud.chars.findIndex((c, i) => c.ch === '接' && cloud.chars[i + 1].ch === '下') * 0.1;
  assert.ok(near(afterCue.start, cloudStart, 1e-6), `${afterCue.start} vs ${cloudStart}`);
  const extraCue = cues.find((c) => c.text.startsWith('這一段'))!;
  assert.ok(
    extraCue.start >= cloud.chars.findIndex((c) => c.ch === '形') * 0.1 && extraCue.end <= afterCue.start + 1e-9,
  );
  for (let i = 1; i < cues.length; i++)
    assert.ok(cues[i].start >= cues[i - 1].start && cues[i - 1].end <= cues[i].start + 1e-9);
});

test('normalizeMarks turns half-width marks after Chinese into full-width ones and leaves numbers alone', () => {
  assert.equal(normalizeMarks('你好,世界.真的?對!'), '你好，世界。真的？對！');
  assert.equal(normalizeMarks('增加2.5倍,約3,000人'), '增加2.5倍，約3,000人');
});

test('a real excerpt of the debate: the reference text and marks are kept, the times follow the speech', () => {
  const fx: { reference: string; cloud: { ch: string; start: number; end: number; mark: string }[] } = JSON.parse(
    readFileSync(new URL('../../fixtures/debate-excerpt.json', import.meta.url), 'utf8'),
  );
  const ref = parseReference(fx.reference);
  const { cues, via } = mergeSources(ref, { chars: fx.cloud, breaks: new Set<number>() });
  assert.equal(via, 'cloud+reference');
  const refText = ref.text;
  assert.equal(texts(cues).join(''), refText.replace(/\s/g, ''));
  // 句尾的標點和人工逐字稿一樣多
  const count = (s: string) => (s.match(/[。？！]/g) || []).length;
  assert.equal(count(texts(cues).join('')), count(refText));
  assert.ok(cues.every((c) => c.end >= c.start) && cues.every((c, i) => i === 0 || c.start >= cues[i - 1].start));
  // 「現在綠色執政…」這句開始的時間和雲端「现在绿色执政」的時間一致（誤差 0.6 秒內）
  const cue = cues.find((c) => c.text.startsWith('現在綠色執政'));
  const j = fx.cloud.findIndex((c, i) => c.ch === '现' && fx.cloud[i + 1]?.ch === '在' && fx.cloud[i + 2]?.ch === '绿');
  assert.ok(j >= 0 && cue, 'sentence found');
  assert.ok(Math.abs(cue.start - fx.cloud[j].start) < 0.6, `${cue.start} vs ${fx.cloud[j].start}`);
  // 整段的時間範圍落在雲端這一塊裡
  assert.ok(cues[0].start >= fx.cloud[0].start - 1 && cues.at(-1)!.end <= fx.cloud.at(-1)!.end + 2);
});

test('buildTranscript reports its phases: chunks while transcribing, then align when a reference is merged', async () => {
  const { buildTranscript } = await import('#lib/server/transcript/source.ts');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = (await import('node:path')).default;
  const pcm = Buffer.alloc(8 * 32000);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  const wav = path.join(mkdtempSync(path.join(tmpdir(), 'debate-phases-')), 'a.wav');
  writeFileSync(wav, Buffer.concat([h, pcm]));
  const request = async () => ({
    text: '各位观众，大家好。',
    words: [...'各位观众大家好'].map((word, i) => ({ word, start: i * 0.2, end: i * 0.2 + 0.18 })),
  });
  const run = async (reference: string) => {
    const stages: (string | undefined)[] = [];
    const r = await buildTranscript({
      url: 'https://youtu.be/abcdefghijk',
      reference,
      download: async () => wav,
      request,
      getMeta: async () => null,
      onProgress: (p) => stages.push(p.stage),
    });
    return { r, stages };
  };
  const cloudOnly = await run('');
  assert.deepEqual([...new Set(cloudOnly.stages)], ['chunks']);
  assert.equal(cloudOnly.r.via, 'cloud');
  const merged = await run('各位觀眾，大家好。');
  assert.deepEqual([...new Set(merged.stages)], ['chunks', 'align']);
  assert.equal(merged.r.via, 'cloud+reference');
});
