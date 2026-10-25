import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const cache = mkdtempSync(path.join(tmpdir(), 'debate-test-'));
process.env.WHISPER_MODEL_DIR = path.join(cache, 'models');
process.env.YT_DLP_DIR = path.join(cache, 'bin');
mkdirSync(process.env.WHISPER_MODEL_DIR);
mkdirSync(process.env.YT_DLP_DIR);

const { ensureModel, modelPath, normalizeSegments, transcribeVideo } = await import('../lib/whisper.js');
const { ensureYtDlp, binPath } = await import('../lib/ytdlp.js');

test('normalizeSegments converts times, drops empties and repeats, clips overlaps', () => {
  const cues = normalizeSegments([
    ['00:00:01,000', '00:00:05,000', ' 第一句\n'],
    { start: '00:00:04,500', end: '00:00:06,000', text: '   ' },
    ['00:00:04,000', '00:01:02,500', '第二句'],
    ['00:01:02,500', '00:01:03,000', '第二句'],
  ]);
  assert.deepEqual(cues, [
    { start: 1, end: 4, text: '第一句' },
    { start: 4, end: 62.5, text: '第二句' },
  ]);
});

test('ensureModel reuses a cached model without downloading', async () => {
  process.env.WHISPER_MODEL = 'tiny';
  writeFileSync(modelPath('tiny'), 'x');
  let calls = 0;
  const file = await ensureModel(() => calls++);
  assert.equal(file, modelPath('tiny'));
  assert.equal(calls, 0);
});

test('ensureModel rejects a missing explicit model path', async () => {
  process.env.WHISPER_MODEL = '/nonexistent/model.bin';
  await assert.rejects(ensureModel(), /找不到模型檔/);
});

test('ensureYtDlp reuses a cached binary without downloading', async () => {
  writeFileSync(binPath(), 'x');
  let calls = 0;
  assert.equal(await ensureYtDlp(() => calls++), binPath());
  assert.equal(calls, 0);
});

test('transcribeVideo cleans its temp dir when the download fails', { timeout: 60000 }, async () => {
  process.env.WHISPER_MODEL = 'tiny';
  // 假的 yt-dlp：直接失敗，測試不需要網路
  const fake = path.join(cache, 'fake-yt-dlp');
  writeFileSync(fake, '#!/bin/sh\necho boom >&2\nexit 1\n');
  chmodSync(fake, 0o755);
  process.env.YT_DLP_PATH = fake;
  const ls = () => readdirSync(tmpdir()).filter((f) => f.startsWith('debate-whisper-'));
  const before = ls().length;
  await assert.rejects(transcribeVideo('aaaaaaaaaaa'), /音訊下載失敗：boom/);
  delete process.env.YT_DLP_PATH;
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(ls().length, before);
});

test('buildWhisperPrompt adds a short, de-duplicated name list and stays within the length cap', async () => {
  const { buildWhisperPrompt } = await import('../lib/whisper.js');
  assert.equal(buildWhisperPrompt(), buildWhisperPrompt([]));
  const p = buildWhisperPrompt(['侯友宜', '賴清德', '侯友宜', ' ', '柯文哲', '李進勇']);
  assert.match(p, /出席人員：侯友宜、賴清德、柯文哲、李進勇。$/);
  const many = buildWhisperPrompt(Array.from({ length: 30 }, (_, i) => `候選人名字${i}號`));
  assert.ok(many.length <= 120 + 1, `too long: ${many.length}`);
});
