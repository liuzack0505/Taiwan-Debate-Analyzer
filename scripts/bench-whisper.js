// 語音轉文字的速度與一致度量測。用法見 --help。
// 每個 variant 載入一次模型、先暖機（不計時，Vulkan/Metal 第一次要編 shader），再用和正式流程相同的 10 分鐘分段轉錄同一段音訊。
// 在 Windows 和 macOS 上都能跑；沒有 nvidia-smi 時只是不報 GPU 記憶體。
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { contextOptions, downloadWav, ensureModel, modelName, normalizeSegments } from '../lib/whisper.js';

const require = createRequire(import.meta.url);

const HELP = `用法：node scripts/bench-whisper.js (--wav <16kHz 單聲道 wav> | --video <YouTube id>) [選項]

  --seconds N        只量前 N 秒（預設 600；--video 時也只下載這麼多）
  --variants a,b,c   要比的設定，第一個是基準（預設 baseline,flash）
                       baseline   舊的設定：只有 use_gpu
                       default    目前程式的預設（contextOptions）
                       flash      目前的預設 + flash_attn 開
                       noflash    目前的預設 + flash_attn 關
                       cpu        不用 GPU
                       device-N   baseline + gpu_device N（N 是 getGpuDevices() 的 index）
  --model NAME       模型名稱或 .bin 路徑（預設：中文用的 Breeze，或 WHISPER_MODEL）
  --lang zh|auto     轉錄語言（預設 zh）
  --out FILE         把結果 JSON 另存成檔案
  --help             顯示這段說明

輸出每個 variant 的 loadMs、transcribeMs、rtf（轉錄時間 / 音訊長度，越小越快）、GPU 記憶體尖峰（有 nvidia-smi 才有）、
和第一個 variant 的文字一致度 agreement（1 = 完全相同）。flash 等設定只有在更快且 agreement ≥ 0.99 時才適合設成預設。`;

// 去掉空白後的字元一致度：1 - 編輯距離 / 較長的長度
export function agreement(a, b) {
  const x = String(a).replace(/\s+/g, '');
  const y = String(b).replace(/\s+/g, '');
  if (!x.length && !y.length) return 1;
  let prev = new Int32Array(y.length + 1);
  let cur = new Int32Array(y.length + 1);
  for (let j = 0; j <= y.length; j++) prev[j] = j;
  for (let i = 1; i <= x.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return 1 - prev[y.length] / Math.max(x.length, y.length);
}

export function parseArgs(argv) {
  const o = { seconds: 600, variants: ['baseline', 'flash'], lang: 'zh' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = () => argv[++i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--wav') o.wav = v();
    else if (a === '--video') o.video = v();
    else if (a === '--seconds') o.seconds = Number(v());
    else if (a === '--variants') o.variants = v().split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--model') o.model = v();
    else if (a === '--lang') o.lang = v();
    else if (a === '--out') o.out = v();
    else throw new Error(`不認得的參數：${a}`);
  }
  return o;
}

export function variantOptions(name, model, devices) {
  const base = { model, use_gpu: true, no_prints: true };
  const current = contextOptions({ model, devices });
  if (name === 'baseline') return base;
  if (name === 'default') return current;
  if (name === 'flash') return { ...current, flash_attn: true };
  if (name === 'noflash') return { ...current, flash_attn: false };
  if (name === 'cpu') return { model, use_gpu: false, no_prints: true };
  const m = name.match(/^device-(\d+)$/);
  if (m) return { ...base, gpu_device: Number(m[1]) };
  throw new Error(`不認得的 variant：${name}`);
}

// 每 500 ms 問一次 nvidia-smi，記下用掉的 GPU 記憶體（MiB）最大值；沒有 nvidia-smi 就回 null
function sampleGpuMemory() {
  let peak = null;
  let stopped = false;
  const tick = () =>
    execFile('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { timeout: 3000 }, (err, out) => {
      if (err || stopped) return;
      const used = Math.max(...String(out).split('\n').map(Number).filter(Number.isFinite));
      if (Number.isFinite(used)) peak = Math.max(peak ?? 0, used);
    });
  tick();
  const timer = setInterval(tick, 500);
  return () => {
    stopped = true;
    clearInterval(timer);
    return peak;
  };
}

async function runVariant(binding, name, options, wav, audioMs, lang, chunkMs = 600_000) {
  const stopSampling = sampleGpuMemory();
  const t0 = performance.now();
  const ctx = binding.createWhisperContext(options);
  const loadMs = Math.round(performance.now() - t0);
  try {
    const zh = lang === 'zh';
    const common = { fname_inp: wav, language: zh ? 'zh' : 'auto' };
    await binding.transcribeAsync(ctx, { ...common, offset_ms: 0, duration_ms: Math.min(30_000, audioMs) }); // 暖機
    const segments = [];
    const t1 = performance.now();
    for (let offset = 0; offset < audioMs; offset += chunkMs) {
      const r = await binding.transcribeAsync(ctx, { ...common, offset_ms: offset, duration_ms: Math.min(chunkMs, audioMs - offset) });
      segments.push(...r.segments);
    }
    const transcribeMs = Math.round(performance.now() - t1);
    const text = normalizeSegments(segments).map((c) => c.text).join('');
    return { variant: name, options: { ...options, model: path.basename(options.model) }, loadMs, transcribeMs, rtf: +(transcribeMs / audioMs).toFixed(3), gpuMemoryPeakMiB: stopSampling(), chars: text.length, text };
  } finally {
    try {
      ctx.free();
    } catch {}
    stopSampling();
  }
}

export async function main(argv) {
  const args = parseArgs(argv);
  if (args.help || (!args.wav && !args.video)) {
    console.log(HELP);
    return;
  }
  const binding = require('whisper-cpp-node');
  const devices = binding.getGpuDevices?.() ?? [];
  console.error('GPU 裝置：', JSON.stringify(devices.map(({ index, description, type, memory_total }) => ({ index, description, type, memoryGB: +(memory_total / 1e9).toFixed(1) }))));

  if (args.model) process.env.WHISPER_MODEL = args.model;
  const modelFile = await ensureModel((p) => p.stage === 'model' && p.total && process.stderr.write(`模型下載 ${Math.round((p.done / p.total) * 100)}%`), args.lang === 'zh');

  let dir;
  let wav = args.wav;
  try {
    if (!wav) {
      dir = await mkdtemp(path.join(tmpdir(), 'debate-bench-'));
      wav = path.join(dir, 'audio.wav');
      console.error(`下載並轉檔前 ${args.seconds} 秒…`);
      await downloadWav(args.video, dir, wav, { maxSeconds: args.seconds });
    }
    if (!existsSync(wav)) throw new Error(`找不到 wav：${wav}`);
    const fileMs = Math.round(((await stat(wav)).size - 44) / 32); // 16 kHz 16-bit 單聲道 = 32 bytes/ms
    const audioMs = args.seconds ? Math.min(fileMs, args.seconds * 1000) : fileMs;

    const results = [];
    for (const name of args.variants) {
      console.error(`量測 ${name}…`);
      results.push(await runVariant(binding, name, variantOptions(name, modelFile, devices), wav, audioMs, args.lang));
    }
    const first = results[0];
    for (const r of results) {
      r.agreement = +agreement(first.text, r.text).toFixed(4);
      r.speedupVsFirst = +(first.transcribeMs / r.transcribeMs).toFixed(2);
    }
    const report = {
      platform: `${process.platform}-${process.arch}`,
      model: modelName(args.lang === 'zh'),
      audioSeconds: Math.round(audioMs / 1000),
      devices,
      results: results.map(({ text, ...r }) => r),
    };
    console.table(report.results.map(({ variant, loadMs, transcribeMs, rtf, gpuMemoryPeakMiB, agreement: ag, speedupVsFirst }) => ({ variant, loadMs, transcribeMs, rtf, gpuMemoryPeakMiB, agreement: ag, speedupVsFirst })));
    console.log(JSON.stringify(report, null, 2));
    if (args.out) {
      await mkdir(path.dirname(path.resolve(args.out)), { recursive: true });
      await writeFile(args.out, JSON.stringify({ ...report, texts: Object.fromEntries(results.map((r) => [r.variant, r.text])) }, null, 2));
    }
  } finally {
    if (dir) rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
