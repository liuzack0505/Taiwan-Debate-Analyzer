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

const { DEFAULT_MODEL, MODELS, ZH_MODEL, WhisperError, contextOptions, openContext, ensureModel, modelName, modelPath, normalizeSegments, transcribeVideo } = await import('../lib/whisper.js');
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

// 假的 yt-dlp 是 sh 腳本，Windows 不能直接執行；同一條路徑在下面用 download 注入點測
test('transcribeVideo cleans its temp dir when the download fails', { timeout: 60000, skip: process.platform === 'win32' }, async () => {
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
  assert.equal(modelPath('/x/y/custom.bin'), path.resolve('/x/y/custom.bin'));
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

// ---- 推論設定、GPU 後備、載入與下載重疊 ----
const GPUS = [
  { index: 0, name: 'Intel(R) UHD Graphics', description: 'Intel(R) UHD Graphics', type: 'igpu', memory_total: 2e9 },
  { index: 1, name: 'NVIDIA GeForce RTX 3060 Ti', description: 'NVIDIA GeForce RTX 3060 Ti', type: 'gpu', memory_total: 8e9 },
];
const quiet = () => {};
const opts = (o) => contextOptions({ model: 'm.bin', warn: quiet, env: {}, ...o });

test('contextOptions: Windows picks the discrete GPU with the most memory', () => {
  assert.equal(opts({ platform: 'win32', devices: GPUS }).gpu_device, 1);
  assert.equal(opts({ platform: 'win32', devices: [GPUS[1], GPUS[0]] }).gpu_device, 1);
  const two = [{ ...GPUS[1], index: 0, memory_total: 6e9 }, { ...GPUS[1], index: 1, memory_total: 12e9 }];
  assert.equal(opts({ platform: 'win32', devices: two }).gpu_device, 1);
});

test('contextOptions: a single GPU, no devices, or macOS set no device; GPU stays on; never OpenVINO or Core ML', () => {
  for (const o of [opts({ platform: 'win32', devices: [GPUS[1]] }), opts({ platform: 'win32', devices: [] }), opts({ platform: 'darwin', devices: GPUS })]) {
    assert.equal(o.gpu_device, undefined);
    assert.equal(o.use_gpu, true);
    assert.equal(o.use_openvino, undefined);
    assert.equal(o.use_coreml, undefined);
    assert.equal(o.model, 'm.bin');
  }
});

test('contextOptions: WHISPER_GPU_DEVICE wins when valid, warns and falls back to auto when not', () => {
  assert.equal(opts({ platform: 'win32', devices: GPUS, env: { WHISPER_GPU_DEVICE: '0' } }).gpu_device, 0);
  assert.equal(opts({ platform: 'win32', devices: [GPUS[1]], env: { WHISPER_GPU_DEVICE: '1' } }).gpu_device, 1);
  const warnings = [];
  const o = opts({ platform: 'win32', devices: GPUS, env: { WHISPER_GPU_DEVICE: '7' }, warn: (m) => warnings.push(m) });
  assert.equal(o.gpu_device, 1);
  assert.match(warnings[0], /WHISPER_GPU_DEVICE=7/);
  assert.equal(opts({ platform: 'darwin', devices: GPUS, env: { WHISPER_GPU_DEVICE: '0' } }).gpu_device, undefined);
});

test('contextOptions: flash attention follows the per-platform default and WHISPER_FLASH_ATTN overrides it', () => {
  assert.equal(typeof opts({ platform: 'win32' }).flash_attn, 'boolean');
  assert.equal(opts({ platform: 'win32', env: { WHISPER_FLASH_ATTN: '1' } }).flash_attn, true);
  assert.equal(opts({ platform: 'darwin', env: { WHISPER_FLASH_ATTN: '1' } }).flash_attn, true);
  assert.equal(opts({ platform: 'win32', env: { WHISPER_FLASH_ATTN: '0' } }).flash_attn, false);
});

const fakeBinding = ({ gpuFails = false, cpuFails = false, devices = GPUS } = {}) => {
  const created = [];
  let freed = 0;
  return {
    created,
    get freed() {
      return freed;
    },
    getGpuDevices: () => devices,
    createWhisperContext(o) {
      created.push(o);
      if (o.use_gpu && gpuFails) throw new Error('vulkan init failed');
      if (!o.use_gpu && cpuFails) throw new Error('cpu init failed');
      return { free: () => freed++ };
    },
    async transcribeAsync() {
      return { segments: [['00:00:00,000', '00:00:02,000', '你好']] };
    },
  };
};

test('openContext logs the device it runs on', () => {
  const lines = [];
  const b = fakeBinding();
  const { device } = openContext(b, 'x/breeze.bin', { name: 'breeze-asr-25', platform: 'win32', env: {}, log: (m) => lines.push(m), warn: quiet });
  assert.equal(device, 'NVIDIA GeForce RTX 3060 Ti');
  assert.deepEqual(lines, ['[whisper] breeze-asr-25 on NVIDIA GeForce RTX 3060 Ti']);
  assert.equal(b.created[0].gpu_device, 1);
});

test('openContext retries on the CPU when the GPU fails, warns and reports progress', () => {
  const lines = [];
  const warns = [];
  const progress = [];
  const b = fakeBinding({ gpuFails: true });
  const { device } = openContext(b, 'x/breeze.bin', { name: 'breeze-asr-25', platform: 'win32', env: {}, onProgress: (p) => progress.push(p), log: (m) => lines.push(m), warn: (m) => warns.push(m) });
  assert.equal(device, 'CPU');
  assert.equal(b.created.length, 2);
  assert.equal(b.created[1].use_gpu, false);
  assert.match(warns[0], /vulkan init failed/);
  assert.deepEqual(progress, [{ stage: 'cpu-fallback' }]);
  assert.deepEqual(lines, ['[whisper] breeze-asr-25 on CPU']);
});

test('openContext fails with a WhisperError carrying the error text when the CPU fails too', () => {
  assert.throws(
    () => openContext(fakeBinding({ gpuFails: true, cpuFails: true }), 'x.bin', { warn: quiet, log: quiet }),
    (e) => e instanceof WhisperError && e.status === 502 && /cpu init failed/.test(e.message),
  );
});

const withModelFile = async (fn) => {
  await new Promise((r) => setTimeout(r, 150)); // 前一個測試的暫存資料夾是背景刪除的，先等它刪完再數
  const saved = process.env.WHISPER_MODEL;
  process.env.WHISPER_MODEL = 'overlap-test';
  writeFileSync(modelPath('overlap-test'), 'x');
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env.WHISPER_MODEL;
    else process.env.WHISPER_MODEL = saved;
  }
};
const tmpDirs = () => readdirSync(tmpdir()).filter((f) => f.startsWith('debate-whisper-'));

test('transcribeVideo loads the model while the audio is still downloading, and returns cues', async () => {
  await withModelFile(async () => {
    const b = fakeBinding();
    const order = [];
    const origCreate = b.createWhisperContext;
    b.createWhisperContext = (o) => (order.push('context'), origCreate(o));
    const download = async (id, dir, wav) => {
      order.push('download-start');
      await new Promise((r) => setTimeout(r, 300));
      writeFileSync(wav, Buffer.alloc(44 + 32 * 2000)); // 2 秒的 16 kHz wav
      order.push('download-end');
    };
    const r = await transcribeVideo('aaaaaaaaaaa', { title: '政見', binding: b, download, log: quiet, warn: quiet });
    assert.deepEqual(order, ['download-start', 'context', 'download-end']);
    assert.equal(r.via, 'whisper');
    assert.deepEqual(r.cues, [{ start: 0, end: 2, text: '你好' }]);
    assert.equal(b.freed, 1);
  });
});

test('transcribeVideo frees a late-loaded context and removes its temp dir when the download fails', async () => {
  await withModelFile(async () => {
    const b = fakeBinding();
    const before = tmpDirs().length;
    const download = async () => {
      await new Promise((r) => setTimeout(r, 100));
      throw new WhisperError('音訊下載失敗：boom');
    };
    await assert.rejects(transcribeVideo('aaaaaaaaaaa', { title: '政見', binding: b, download, log: quiet, warn: quiet }), /音訊下載失敗：boom/);
    assert.equal(b.freed, 1);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(tmpDirs().length, before);
  });
});

test('transcribeVideo frees the context and removes its temp dir when aborted while downloading', async () => {
  await withModelFile(async () => {
    const b = fakeBinding();
    const before = tmpDirs().length;
    const ac = new AbortController();
    const download = async () => {
      await new Promise((r) => setTimeout(r, 100));
      ac.abort();
    };
    await assert.rejects(transcribeVideo('aaaaaaaaaaa', { title: '政見', binding: b, download, signal: ac.signal, log: quiet, warn: quiet }), /已取消/);
    assert.equal(b.freed, 1);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(tmpDirs().length, before);
  });
});

test.after(() => modelServer.close());
