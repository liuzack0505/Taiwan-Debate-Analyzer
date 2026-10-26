import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const cache = mkdtempSync(path.join(tmpdir(), 'debate-test-'));
process.env.WHISPER_MODEL_DIR = path.join(cache, 'models');
process.env.YT_DLP_DIR = path.join(cache, 'bin');
mkdirSync(process.env.WHISPER_MODEL_DIR);
mkdirSync(process.env.YT_DLP_DIR);

const { DEFAULT_MODEL, MODELS, ZH_MODEL, ensureModel, modelName, modelPath, normalizeSegments, transcribeVideo } = await import('../lib/whisper.js');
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

// ---- 依語言選模型、下載後檢查碼 ----
const withEnv = async (value, fn) => {
  const saved = process.env.WHISPER_MODEL;
  if (value === undefined) delete process.env.WHISPER_MODEL;
  else process.env.WHISPER_MODEL = value;
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env.WHISPER_MODEL;
    else process.env.WHISPER_MODEL = saved;
  }
};

test('modelName: Chinese gets Breeze, other languages the general model, WHISPER_MODEL wins for both', async () => {
  await withEnv(undefined, () => {
    assert.equal(modelName(true), 'breeze-asr-25');
    assert.equal(modelName(false), DEFAULT_MODEL);
    assert.equal(ZH_MODEL, 'breeze-asr-25');
    assert.equal(path.basename(modelPath(modelName(true))), 'ggml-breeze-q8_0.bin');
    assert.equal(path.basename(modelPath(modelName(false))), 'ggml-large-v3-turbo.bin');
  });
  await withEnv('small', () => {
    assert.equal(modelName(true), 'small');
    assert.equal(modelName(false), 'small');
  });
  // 不在表裡的名字和路徑照舊
  assert.equal(path.basename(modelPath('tiny')), 'ggml-tiny.bin');
  assert.equal(modelPath('/x/y/custom.bin'), '/x/y/custom.bin');
  assert.match(MODELS['breeze-asr-25'].sha256, /^[0-9a-f]{64}$/);
});

// 本機假的模型伺服器：/good 回正確內容，/bad 回別的內容；記下請求次數
const BODY = Buffer.from('pretend-model-bytes');
let hits = 0;
const modelServer = createServer((req, res) => {
  hits++;
  const body = req.url === '/bad' ? Buffer.from('something else!!!!!') : BODY;
  res.writeHead(200, { 'content-length': body.length }).end(body);
});
await new Promise((r) => modelServer.listen(0, r));
const base = `http://127.0.0.1:${modelServer.address().port}`;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const table = (route) => ({ fake: { file: 'ggml-fake.bin', url: `${base}${route}`, sha256: sha(BODY) } });

test('a downloaded model with the right checksum is cached and then reused without a request', async () => {
  await withEnv('fake', async () => {
    hits = 0;
    const models = table('/good');
    const file = await ensureModel(() => {}, true, models);
    assert.equal(path.basename(file), 'ggml-fake.bin');
    assert.ok(existsSync(file));
    assert.equal(hits, 1);
    assert.equal(await ensureModel(() => {}, true, models), file);
    assert.equal(hits, 1, 'cached file: no second request');
  });
});

test('a downloaded model with the wrong checksum is deleted, not cached, and the error names the file', async () => {
  await withEnv('fake2', async () => {
    const models = { fake2: { file: 'ggml-fake2.bin', url: `${base}/bad`, sha256: sha(BODY) } };
    await assert.rejects(ensureModel(() => {}, true, models), /ggml-fake2\.bin.*檢查碼不符/);
    assert.ok(!existsSync(modelPath('fake2', models)));
    assert.ok(!existsSync(`${modelPath('fake2', models)}.part`));
  });
});

test('transcribeVideo loads the Breeze file for a Chinese title and the general one for an English title', async () => {
  const real = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (u) => (urls.push(String(u)), new Response('nope', { status: 404 }));
  try {
    await withEnv(undefined, async () => {
      await assert.rejects(transcribeVideo('aaaaaaaaaaa', { title: '2026 市長政見發表會' }), /breeze-asr-25.*404/);
      await assert.rejects(transcribeVideo('aaaaaaaaaaa', { title: 'City mayor debate' }), /large-v3-turbo.*404/);
    });
  } finally {
    globalThis.fetch = real;
  }
  assert.match(urls[0], /BRlin\/Breeze-ASR-25-ggml.*ggml-breeze-q8_0\.bin/);
  assert.match(urls[1], /ggerganov\/whisper\.cpp.*ggml-large-v3-turbo\.bin/);
});

test.after(() => modelServer.close());
