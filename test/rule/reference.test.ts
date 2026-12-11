import assert from 'node:assert/strict';
import { test } from 'vitest';
import { hasSentencePunctuation, parseReference, stripSpeakerLabel } from '#lib/rule/segment.ts';

test('SRT: cues keep their start, end and text', () => {
  const srt = '1\n00:00:01,000 --> 00:00:03,500\n各位觀眾大家好。\n\n2\n00:00:04,000 --> 00:00:06,000\n歡迎收看。\n';
  const r = parseReference(srt);
  assert.equal(r.hasTimestamps, true);
  assert.deepEqual(r.cues, [
    { start: 1, end: 3.5, text: '各位觀眾大家好。' },
    { start: 4, end: 6, text: '歡迎收看。' },
  ]);
  assert.equal(r.text, '各位觀眾大家好。歡迎收看。');
});

test('VTT with markup and a header is read like SRT', () => {
  const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<c>你好</c>，世界\n';
  const r = parseReference(vtt);
  assert.equal(r.hasTimestamps, true);
  assert.deepEqual(r.cues, [{ start: 1, end: 2, text: '你好，世界' }]);
});

test('lines that start with a time: each line is a cue until the next line time', () => {
  const r = parseReference('[00:12] 第一句。\n[00:20] 第二句。\n1:05 第三句。');
  assert.equal(r.hasTimestamps, true);
  assert.deepEqual(
    r.cues!.map((c) => [c.start, c.end, c.text]),
    [
      [12, 20, '第一句。'],
      [20, 65, '第二句。'],
      [65, 69, '第三句。'],
    ],
  );
});

test('plain text has no times: cues is null and the text is joined', () => {
  const r = parseReference('各位觀眾，大家好。\n今天談預算。');
  assert.equal(r.hasTimestamps, false);
  assert.equal(r.cues, null);
  assert.equal(r.text, '各位觀眾，大家好。今天談預算。');
});

const NAMES = new Set(['李進勇', '賴清德', '柯文哲', '侯友宜', '王主持']);
const isName = (l: string) => NAMES.has(l.replace(/(先生|女士|候選人)$/, ''));

test('speaker labels made of a known name are removed in plain text', () => {
  const r = parseReference(
    '李進勇：\n各位觀眾，大家好。\n賴清德：我是賴清德。\n侯友宜: 大家好。\n柯文哲 先生：謝謝。',
    isName,
  );
  assert.equal(r.text, '各位觀眾，大家好。我是賴清德。大家好。謝謝。');
});

test('speaker labels are removed from timed cues too', () => {
  const r = parseReference('[00:01] 賴清德：各位好。\n[00:05] 柯文哲：我來說明。', isName);
  assert.deepEqual(
    r.cues!.map((c) => c.text),
    ['各位好。', '我來說明。'],
  );
  const srt = parseReference('1\n00:00:01,000 --> 00:00:02,000\n王主持：開始。\n', isName);
  assert.equal(srt.cues![0].text, '開始。');
});

test('a colon that is not after a known name stays', () => {
  assert.equal(stripSpeakerLabel('好的，請說：我們開始', isName), '好的，請說：我們開始');
  assert.equal(stripSpeakerLabel('2024：選舉年', isName), '2024：選舉年');
  assert.equal(stripSpeakerLabel('賴清德說：我們開始', isName), '賴清德說：我們開始');
  assert.equal(stripSpeakerLabel('主持人：開始', isName), '主持人：開始'); // 不是候選人也不是主持人的名字
  assert.equal(stripSpeakerLabel('賴清德：', isName), '');
  assert.equal(stripSpeakerLabel('賴清德：好'), '賴清德：好'); // 沒有名單就不去掉
});

test('empty input', () => {
  assert.deepEqual(parseReference(''), { cues: null, text: '', hasTimestamps: false });
  assert.deepEqual(parseReference('   \n  '), { cues: null, text: '', hasTimestamps: false });
  assert.deepEqual(parseReference(undefined), { cues: null, text: '', hasTimestamps: false });
});

test('hasSentencePunctuation: about three periods per 100 characters counts, only commas does not', () => {
  const sentence = '這是一句大約三十個字的話用來測試句號的比例有多少句。'; // 約 25 字、1 個句號
  assert.equal(hasSentencePunctuation(sentence.repeat(3)), true);
  assert.equal(hasSentencePunctuation('今天，我們，來談，預算，的，問題，'.repeat(10)), false);
  assert.equal(hasSentencePunctuation('沒有任何標點的一段話'.repeat(20)), false);
  assert.equal(hasSentencePunctuation('一句。'.repeat(3)), true);
  assert.equal(hasSentencePunctuation('Really? Yes!'), true);
  assert.equal(hasSentencePunctuation(''), false);
  // 邊界：100 個字（含標點）裡有 1 個強標點剛好算有；多一點就不算
  assert.equal(hasSentencePunctuation('字'.repeat(99) + '。'), true);
  assert.equal(hasSentencePunctuation('字'.repeat(101) + '。'), false);
  assert.equal(hasSentencePunctuation('字'.repeat(150) + '。'), false);
});
