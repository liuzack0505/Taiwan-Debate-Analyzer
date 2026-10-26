import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import ffmpegPath from 'ffmpeg-static';
import { downloadAudio } from './ytdlp.js';

const require = createRequire(import.meta.url);

const MODEL_DIR = process.env.WHISPER_MODEL_DIR || path.join(homedir(), '.cache', 'debate-analyzer', 'models');
const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-%s.bin';
export const DEFAULT_MODEL = 'large-v3-turbo'; // 一般模型：非中文的音訊
export const ZH_MODEL = 'breeze-asr-25'; // 中文音訊的預設：聯發科 Breeze-ASR-25（台灣華語），社群轉的 ggml 檔
// 不在這張表裡的名字走舊規則：ggerganov/whisper.cpp 的 ggml-<名字>.bin，或自己給的路徑。有 sha256 的檔案下載後一定要比對
export const MODELS = {
  'breeze-asr-25': {
    file: 'ggml-breeze-q8_0.bin',
    url: 'https://huggingface.co/BRlin/Breeze-ASR-25-ggml/resolve/main/ggml-breeze-q8_0.bin',
    sha256: '669eb226a0e23b42465a6d2f60ce1902fbd534e19faab59511730420eb25e90d',
  },
};
// 簡體/繁體都會被模型輸出；用繁體提示詞讓它偏向繁體
const ZH_PROMPT = '以下是繁體中文的政見發表會逐字稿。';

// Whisper 的 initial prompt 只吃約 200 token，名單要短：最多 8 個名字、整段不超過 120 字
export function buildWhisperPrompt(names = []) {
  const uniq = [...new Set(names.map((n) => String(n || '').trim()).filter(Boolean))].slice(0, 8);
  if (!uniq.length) return ZH_PROMPT;
  let list = '';
  for (const n of uniq) {
    const next = list ? `${list}、${n}` : n;
    if (ZH_PROMPT.length + 6 + next.length > 120) break;
    list = next;
  }
  return list ? `${ZH_PROMPT}出席人員：${list}。` : ZH_PROMPT;
}

export class WhisperError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

export function isSupported() {
  return process.platform === 'darwin' ? process.arch === 'arm64' : process.platform === 'win32' && process.arch === 'x64';
}

// ---- 推論設定（依平台）----

// 各平台是否預設開 flash attention。要由 scripts/bench-whisper.js 的實測結果決定（更快、文字一致度 ≥ 99% 才開）；
// 沒量過的平台維持 false。WHISPER_FLASH_ATTN=0|1 可強制覆蓋。
// win32：RTX 3060 Ti / Vulkan，Breeze q8，10 分鐘中文，三組交錯重複：轉錄 29.8 s → 21.7 s（約 1.37 倍），文字一致度 0.995（見 scripts/bench-win32-rtx3060ti.json）。
// darwin：還沒在 Mac 上量過，在 Mac 跑 bench-whisper.js 確認後再改
export const FLASH_ATTN_DEFAULT = { win32: true, darwin: false };

// Windows 有多張 GPU 時：WHISPER_GPU_DEVICE 指定的編號優先；否則挑獨立顯卡（type 'gpu'）中記憶體最大的，沒有就第一張。
// macOS 只有一顆 Metal GPU，不選。device.index 是 binding 自己的編號，不是 nvidia-smi 的
function pickDevice(devices, platform, env, warn) {
  if (platform !== 'win32' || !devices.length) return undefined;
  const want = env.WHISPER_GPU_DEVICE;
  if (want !== undefined && want !== '') {
    const hit = devices.find((d) => String(d.index) === String(want).trim());
    if (hit) return hit;
    warn(`[whisper] WHISPER_GPU_DEVICE=${want} 不是可用的 GPU 編號（可用：${devices.map((d) => d.index).join('、')}），改用自動選擇`);
  }
  if (devices.length < 2) return undefined;
  const discrete = devices.filter((d) => d.type === 'gpu');
  return (discrete.length ? discrete : devices).reduce((a, b) => (b.memory_total > a.memory_total ? b : a));
}

// 不開 OpenVINO（只有 Intel 能用）和 Core ML（需要 Breeze 沒有的 *-encoder.mlmodelc）
export function contextOptions({ model, platform = process.platform, devices = [], env = process.env, warn = console.warn } = {}) {
  const flash = env.WHISPER_FLASH_ATTN === '1' ? true : env.WHISPER_FLASH_ATTN === '0' ? false : FLASH_ATTN_DEFAULT[platform] ?? false;
  const opts = { model, use_gpu: true, flash_attn: flash, no_prints: true };
  const device = pickDevice(devices, platform, env, warn);
  if (device) opts.gpu_device = device.index;
  return opts;
}

// GPU 開不起來就改用 CPU（慢很多，所以通知使用者），CPU 也失敗才報錯。回傳 { ctx, device }
export function openContext(binding, model, { name = '', platform = process.platform, env = process.env, onProgress = () => {}, log = console.log, warn = console.warn } = {}) {
  let devices = [];
  try {
    devices = binding.getGpuDevices?.() ?? [];
  } catch {}
  const opts = contextOptions({ model, platform, devices, env, warn });
  let ctx;
  let device;
  try {
    ctx = binding.createWhisperContext(opts);
    const d = devices.find((x) => x.index === opts.gpu_device) ?? devices[0];
    device = d ? d.description || d.name : platform === 'darwin' ? 'Metal' : 'GPU';
  } catch (e) {
    warn(`[whisper] GPU 啟動失敗，改用 CPU（會慢很多）：${e.message}`);
    onProgress({ stage: 'cpu-fallback' });
    try {
      ctx = binding.createWhisperContext({ model, use_gpu: false, flash_attn: false, no_prints: true });
    } catch (e2) {
      throw new WhisperError(`無法載入 whisper：${e2.message}`);
    }
    device = 'CPU';
  }
  log(`[whisper] ${name || path.basename(model)} on ${device}`);
  return { ctx, device };
}

function loadBinding() {
  if (!isSupported()) throw new WhisperError(`此平台（${process.platform}-${process.arch}）不支援語音轉文字`);
  try {
    return require('whisper-cpp-node');
  } catch (e) {
    throw new WhisperError(`無法載入 whisper：${e.message}`);
  }
}

// ---- 模型 ----

// WHISPER_MODEL 一律優先；否則中文用 Breeze，其他語言用一般模型
export function modelName(zh = false) {
  return process.env.WHISPER_MODEL || (zh ? ZH_MODEL : DEFAULT_MODEL);
}

export function modelPath(name = modelName(), models = MODELS) {
  if (name.includes('/') || name.endsWith('.bin')) return path.resolve(name);
  return path.join(MODEL_DIR, models[name]?.file ?? `ggml-${name}.bin`);
}

const sha256Of = (file) =>
  new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(file).on('data', (c) => h.update(c)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });

export async function ensureModel(onProgress = () => {}, zh = false, models = MODELS) {
  const name = modelName(zh);
  const file = modelPath(name, models);
  if (existsSync(file)) return file;
  if (name.includes('/') || name.endsWith('.bin')) throw new WhisperError(`找不到模型檔 ${file}`);

  await mkdir(MODEL_DIR, { recursive: true });
  const entry = models[name];
  const res = await fetch(entry?.url ?? MODEL_URL.replace('%s', name));
  if (!res.ok || !res.body) throw new WhisperError(`模型下載失敗（${name}，HTTP ${res.status}）`);
  const total = Number(res.headers.get('content-length')) || 0;
  const tmp = `${file}.part`;
  let got = 0;
  let last = 0;
  const body = Readable.fromWeb(res.body);
  body.on('data', (c) => {
    got += c.length;
    if (Date.now() - last > 500) {
      last = Date.now();
      onProgress({ stage: 'model', done: got, total });
    }
  });
  try {
    await pipeline(body, createWriteStream(tmp));
    if (total && (await stat(tmp)).size !== total) throw new WhisperError('模型下載不完整');
    if (entry?.sha256 && (await sha256Of(tmp)) !== entry.sha256) throw new WhisperError(`下載的模型檔 ${entry.file} 和預期的不一樣（檢查碼不符），已刪除；請稍後再試，或用 WHISPER_MODEL 指定其他模型`);
    await rename(tmp, file);
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e instanceof WhisperError ? e : new WhisperError(`模型下載失敗：${e.message}`);
  }
  onProgress({ stage: 'model', done: total, total });
  return file;
}

// ---- 音訊 ----

// 用 yt-dlp 抓音訊，再用內建 ffmpeg 轉成 16kHz 單聲道 wav（寫到磁碟，避免整段 PCM 佔記憶體）
export async function downloadWav(videoId, dir, wavFile, { onProgress = () => {}, signal, maxSeconds } = {}) {
  let source;
  try {
    source = await downloadAudio(videoId, dir, { onProgress, signal });
  } catch (e) {
    throw new WhisperError(signal?.aborted ? '已取消' : `音訊下載失敗：${e.message}`);
  }
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', source, '-vn', '-ac', '1', '-ar', '16000'];
  if (maxSeconds) args.push('-t', String(maxSeconds));
  args.push('-c:a', 'pcm_s16le', wavFile);
  await new Promise((resolve, reject) => {
    const ff = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'], signal });
    let err = '';
    ff.stderr.on('data', (d) => (err += d));
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.trim().split('\n').pop() || `ffmpeg exit ${code}`))));
  }).catch((e) => {
    throw new WhisperError(signal?.aborted ? '已取消' : `音訊轉檔失敗：${e.message}`);
  });
  rm(source, { force: true }).catch(() => {});
}

// ---- 轉錄 ----

function toSeconds(ts) {
  const m = String(ts).match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000 : 0;
}

// segments: [[start, end, text], ...] 或 { start, end, text }
export function normalizeSegments(segments) {
  const cues = [];
  for (const seg of segments) {
    const [s, e, t] = Array.isArray(seg) ? seg : [seg.start, seg.end, seg.text];
    const text = String(t || '').replace(/\s*\n\s*/g, ' ').trim();
    if (!text) continue;
    const prev = cues[cues.length - 1];
    // 靜音時 whisper 常重複吐同一句
    if (prev && prev.text === text) continue;
    cues.push({ start: toSeconds(s), end: toSeconds(e), text });
  }
  for (let i = 0; i < cues.length - 1; i++) cues[i].end = Math.min(cues[i].end, cues[i + 1].start);
  return cues;
}

const hasCjk = (s) => /[㐀-鿿]/.test(s || '');

let busy = false;

// binding / download / log / warn：測試用的注入點
export async function transcribeVideo(videoId, { title, names = [], onProgress = () => {}, signal, maxSeconds, chunkSeconds = 600, binding = loadBinding(), download = downloadWav, log, warn } = {}) {
  if (busy) throw new WhisperError('語音轉文字正在處理另一部影片，請稍後再試', 503);
  busy = true;
  let dir;
  let ctx;
  try {
    const zh = title == null || hasCjk(title);
    const model = await ensureModel(onProgress, zh);
    dir = await mkdtemp(path.join(tmpdir(), 'debate-whisper-'));
    const wav = path.join(dir, 'audio.wav');
    // 載入模型（同步的原生呼叫，要幾秒）和下載音訊互不相依：先讓下載（子行程）跑起來，下一個 tick 再載入模型。
    // 兩邊都跑完才判斷結果，這樣下載失敗時晚到的 context 也會被 finally 釋放
    const downloading = download(videoId, dir, wav, { onProgress, signal, maxSeconds });
    const loading = new Promise((resolve, reject) =>
      setImmediate(() => {
        try {
          resolve(openContext(binding, model, { name: modelName(zh), onProgress, log, warn }));
        } catch (e) {
          reject(e);
        }
      }),
    );
    const [dl, ld] = await Promise.allSettled([downloading, loading]);
    if (ld.status === 'fulfilled') ctx = ld.value.ctx;
    if (dl.status === 'rejected') throw dl.reason;
    if (ld.status === 'rejected') throw ld.reason;
    if (signal?.aborted) throw new WhisperError('已取消');

    const totalMs = Math.round(((await stat(wav)).size - 44) / 32); // 16kHz 16-bit 單聲道 = 32 bytes/ms
    const segments = [];
    // 原生轉錄無法中途取消，所以分段執行，每段之間檢查是否已取消，也順便回報進度
    for (let offset = 0; offset < totalMs; offset += chunkSeconds * 1000) {
      if (signal?.aborted) throw new WhisperError('已取消');
      const result = await binding.transcribeAsync(ctx, {
        fname_inp: wav,
        language: zh ? 'zh' : 'auto',
        offset_ms: offset,
        duration_ms: Math.min(chunkSeconds * 1000, totalMs - offset),
        ...(zh ? { prompt: buildWhisperPrompt(names) } : {}),
      });
      segments.push(...result.segments);
      onProgress({ stage: 'transcribe', done: Math.min(offset + chunkSeconds * 1000, totalMs), total: totalMs });
    }
    const cues = normalizeSegments(segments);
    return { lang: zh ? 'zh' : 'auto', auto: true, cues, via: 'whisper' };
  } catch (e) {
    throw e instanceof WhisperError ? e : new WhisperError(`語音轉文字失敗：${e.message}`);
  } finally {
    busy = false;
    try {
      ctx?.free();
    } catch {}
    if (dir) rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
