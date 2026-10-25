import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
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
export const DEFAULT_MODEL = 'large-v3-turbo';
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

function loadBinding() {
  if (!isSupported()) throw new WhisperError(`此平台（${process.platform}-${process.arch}）不支援語音轉文字`);
  try {
    return require('whisper-cpp-node');
  } catch (e) {
    throw new WhisperError(`無法載入 whisper：${e.message}`);
  }
}

// ---- 模型 ----

export function modelName() {
  return process.env.WHISPER_MODEL || DEFAULT_MODEL;
}

export function modelPath(name = modelName()) {
  return name.includes('/') || name.endsWith('.bin') ? path.resolve(name) : path.join(MODEL_DIR, `ggml-${name}.bin`);
}

export async function ensureModel(onProgress = () => {}) {
  const name = modelName();
  const file = modelPath(name);
  if (existsSync(file)) return file;
  if (name.includes('/') || name.endsWith('.bin')) throw new WhisperError(`找不到模型檔 ${file}`);

  await mkdir(MODEL_DIR, { recursive: true });
  const res = await fetch(MODEL_URL.replace('%s', name));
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
    await rename(tmp, file);
  } catch (e) {
    rm(tmp, { force: true }).catch(() => {});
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

export async function transcribeVideo(videoId, { title, names = [], onProgress = () => {}, signal, maxSeconds, chunkSeconds = 600 } = {}) {
  const binding = loadBinding();
  if (busy) throw new WhisperError('語音轉文字正在處理另一部影片，請稍後再試', 503);
  busy = true;
  let dir;
  let ctx;
  try {
    const model = await ensureModel(onProgress);
    dir = await mkdtemp(path.join(tmpdir(), 'debate-whisper-'));
    const wav = path.join(dir, 'audio.wav');
    await downloadWav(videoId, dir, wav, { onProgress, signal, maxSeconds });
    if (signal?.aborted) throw new WhisperError('已取消');

    ctx = binding.createWhisperContext({ model, use_gpu: true, no_prints: true });
    const zh = title == null || hasCjk(title);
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
