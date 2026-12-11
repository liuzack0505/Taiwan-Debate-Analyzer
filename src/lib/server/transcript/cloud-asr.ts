// 雲端語音辨識（OpenRouter 的 /audio/transcriptions）：把音訊切成約 2 分鐘的段落（切在安靜的地方），
// 每段送去辨識，拿回帶標點的文字和每個字的時間。這個檔案同時有純函式（切段、切 wav、關鍵字清單），方便測試。
import { pool } from '../pool.ts';
import { settingText } from '../settings.ts';
import { spawn } from 'node:child_process';
import type { VoiceSegment } from '#lib/definition/type/cue.ts';
import ffmpegPath from 'ffmpeg-static';
import type { Progress } from '#lib/definition/type/run.ts';
import type { AsrChar } from './cues.ts';

export interface Span {
  start: number;
  end: number;
}

export const CHUNK_TARGET = 120; // 預設的每段目標長度（秒，設定頁的「音訊切段長度」）；端點每個請求有 60 秒的處理上限，2 分鐘的音訊實測 2–4 秒
export const CHUNK_WINDOW = 20; // 在目標前後各 20 秒內找安靜的地方切

// ---- 切段 ----

// ffmpeg silencedetect 的輸出（stderr）→ [{ start, end }]。只留有頭有尾的靜音
export function parseSilences(log: unknown): Span[] {
  const out: Span[] = [];
  let start: number | null = null;
  for (const line of String(log).split('\n')) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (s) start = Math.max(0, Number(s[1]));
    const e = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (e && start !== null) {
      out.push({ start, end: Number(e[1]) });
      start = null;
    }
  }
  return out;
}

// 每個切點選在目標長度附近的靜音中央（±window 秒內最接近的），沒有就切在目標長度。回傳 [{ start, end }]，涵蓋 0..total
export function planChunks(
  silences: Span[],
  total: number,
  { target = CHUNK_TARGET, window = CHUNK_WINDOW }: { target?: number; window?: number } = {},
): Span[] {
  const chunks: Span[] = [];
  let pos = 0;
  while (total - pos > target + window) {
    const want = pos + target;
    let cut = want;
    let best = Infinity;
    for (const s of silences) {
      const mid = (s.start + s.end) / 2;
      if (mid <= pos + 1 || mid > total) continue;
      const d = Math.abs(mid - want);
      if (d <= window && d < best) (best = d), (cut = mid);
    }
    chunks.push({ start: pos, end: cut });
    pos = cut;
  }
  if (total > pos) chunks.push({ start: pos, end: total });
  return chunks;
}

// ---- wav ----

// 找 wav 的 fmt 和 data 區塊（ffmpeg 寫的檔頭不一定剛好 44 位元組）
export interface WavInfo {
  channels: number;
  sampleRate: number;
  bits: number;
  dataOffset: number;
  dataLength: number;
}

export function parseWav(buf: Buffer): WavInfo {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE')
    throw new Error('不是 wav 檔');
  let pos = 12;
  let fmt: Omit<WavInfo, 'dataOffset' | 'dataLength'> | null = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ')
      fmt = {
        channels: buf.readUInt16LE(pos + 10),
        sampleRate: buf.readUInt32LE(pos + 12),
        bits: buf.readUInt16LE(pos + 22),
      };
    if (id === 'data') {
      if (!fmt) throw new Error('wav 缺少 fmt 區塊');
      // 串流寫出的檔案 data 長度可能是 0xFFFFFFFF：用實際剩下的長度
      const length = size === 0xffffffff || pos + 8 + size > buf.length ? buf.length - (pos + 8) : size;
      return { ...fmt, dataOffset: pos + 8, dataLength: length };
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error('wav 缺少 data 區塊');
}

// 從 wav 切出 [startSec, endSec) 一段，重新包成新的 wav
export function wavSlice(buf: Buffer, startSec: number, endSec: number): Buffer {
  const info = parseWav(buf);
  const frame = (info.channels * info.bits) / 8;
  const from = Math.min(info.dataLength, Math.max(0, Math.round(startSec * info.sampleRate)) * frame);
  const to = Math.min(info.dataLength, Math.max(0, Math.round(endSec * info.sampleRate)) * frame);
  const pcm = buf.subarray(info.dataOffset + from, info.dataOffset + Math.max(from, to));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(info.channels, 22);
  h.writeUInt32LE(info.sampleRate, 24);
  h.writeUInt32LE(info.sampleRate * frame, 28);
  h.writeUInt16LE(frame, 32);
  h.writeUInt16LE(info.bits, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export const wavSeconds = (buf: Buffer): number => {
  const i = parseWav(buf);
  return i.dataLength / (i.sampleRate * ((i.channels * i.bits) / 8));
};

// ---- ffmpeg ----

interface RunOpts {
  signal?: AbortSignal;
}

function runFfmpeg(args: string[], { signal }: RunOpts = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpegPath as unknown as string, ['-hide_banner', '-nostdin', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
      signal,
    });
    let err = '';
    ff.stderr.on('data', (d: Buffer) => (err += d));
    ff.on('error', reject);
    ff.on('close', (code) =>
      code === 0 ? resolve(err) : reject(new Error(err.trim().split('\n').pop() || `ffmpeg exit ${code}`)),
    );
  });
}

// 任何音訊檔 → 16 kHz 單聲道 16-bit wav（每分鐘約 1.9 MB，寫在暫存資料夾）
export const toWav = (source: string, wavFile: string, opts?: RunOpts): Promise<string> =>
  runFfmpeg(
    ['-loglevel', 'error', '-y', '-i', source, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wavFile],
    opts,
  );

// 找安靜的地方（−35 dB 以下、至少 0.4 秒）
export async function detectSilences(wavFile: string, opts?: RunOpts): Promise<Span[]> {
  const log = await runFfmpeg(['-i', wavFile, '-af', 'silencedetect=noise=-35dB:d=0.4', '-f', 'null', '-'], opts);
  return parseSilences(log);
}

// ---- 請求 ----

export const MARKS = '，。？！、；：'; // 辨識結果裡的標點（全形）；強標點是句子結尾
export const STRONG_MARKS = '。？！';
export const MAX_HINTS = 30; // 預設：關鍵字清單最多幾個（設定頁的「關鍵字上限」）（實測 200 個可以、500 個會被拒絕，太多不相干的詞反而會聽錯）

export class CloudAsrError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export const transcribeModel = (): string => settingText('TRANSCRIBE_MODEL');
const audioEndpoint = () =>
  process.env.OPENROUTER_AUDIO_ENDPOINT || 'https://openrouter.ai/api/v1/audio/transcriptions';
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const retryBase = () => Number(process.env.CLOUD_ASR_RETRY_MS || 2000); // 重試等待的基準（毫秒）；只給測試用

// 候選人和主持人的名字 → 關鍵字清單（去空白、去重、最多 MAX_HINTS 個，只放名字）
export function buildKeywordHints({
  candidates = [],
  moderator = null,
  max = MAX_HINTS,
}: {
  candidates?: ({ name?: string } | null | undefined)[];
  moderator?: string | null;
  max?: number;
} = {}): string[] {
  const out: string[] = [];
  for (const raw of [...candidates.map((c) => c?.name), moderator]) {
    const name = String(raw ?? '').replace(/\s+/g, '');
    if (name.length >= 2 && !out.includes(name)) out.push(name);
  }
  return out.slice(0, max);
}

// 一個 wav 段落 → { text, words, segments, cost, seconds }。每一段都要求說話者辨識（segments 帶 speaker）。
// 429 / 5xx / 連線失敗會重試（等 2、4、8、16 秒）；被拒絕（400）時先不帶說話者辨識再送一次，再不行就連關鍵字清單也不帶
export interface AsrWord {
  word?: string;
  start: number;
  end: number;
}
/** 說話者辨識的一段：時間是這一段音訊裡的秒數，speaker 只在這一段音訊裡有意義 */
export interface AsrSegment {
  start: number;
  end: number;
  speaker: number;
  text: string;
}
export interface ChunkResult {
  text: string;
  words: AsrWord[];
  segments: AsrSegment[];
  cost: number;
  seconds: number;
}
export interface ChunkOptions {
  phrases?: string[];
  signal?: AbortSignal;
  /** 轉錄開始時讀的模型：同一部影片的每一段都用同一個 */
  model?: string;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<unknown>;
  retries?: number;
  timeoutMs?: number;
}

export async function transcribeChunk(
  wav: Buffer,
  {
    phrases = [],
    signal,
    model = transcribeModel(),
    fetchImpl = fetch,
    sleepImpl = sleep,
    retries = 4,
    timeoutMs = 100000,
  }: ChunkOptions = {},
): Promise<ChunkResult> {
  const data = wav.toString('base64');
  // 服務回傳的 JSON 形狀不固定
  type Sent = { status: number; j: any; error?: CloudAsrError }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const send = async (withHints: boolean, withVoices: boolean): Promise<Sent> => {
    const azure = {
      ...(withHints && phrases.length ? { phraseList: { phrases } } : {}),
      ...(withVoices ? { diarization: { enabled: true } } : {}),
    };
    const body = {
      model,
      input_audio: { data, format: 'wav' },
      language: 'zh',
      response_format: 'verbose_json',
      timestamp_granularities: ['word'],
      ...(Object.keys(azure).length ? { provider: { options: { azure } } } : {}),
    };
    let last: CloudAsrError | undefined;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal?.aborted) throw new CloudAsrError('已取消');
      try {
        const res = await fetchImpl(audioEndpoint(), {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
        });
        const j: any = await res.json().catch(() => ({})); // eslint-disable-line @typescript-eslint/no-explicit-any
        if (res.ok) return { status: res.status, j };
        const detail = j.error?.message || j.error || JSON.stringify(j).slice(0, 200);
        if (res.status === 429 || res.status >= 500) {
          last = new CloudAsrError(`語音辨識服務回傳 ${res.status}：${detail}`);
          await sleepImpl(retryBase() * 2 ** attempt);
          continue;
        }
        return { status: res.status, j, error: new CloudAsrError(`語音辨識服務回傳 ${res.status}：${detail}`) };
      } catch (e) {
        if (signal?.aborted) throw new CloudAsrError('已取消');
        last = new CloudAsrError(`語音辨識服務連不上：${(e as Error).message}`);
        await sleepImpl(retryBase() * 2 ** attempt);
      }
    }
    throw last;
  };
  let r = await send(true, true);
  if (r.error && r.status === 400) r = await send(true, false); // 被拒絕：先不帶說話者辨識
  if (r.error && r.status === 400 && phrases.length) r = await send(false, false); // 還是被拒絕：連清單也不帶
  if (r.error) throw r.error;
  const { j } = r;
  return {
    text: String(j.text ?? ''),
    words: Array.isArray(j.words) ? j.words : [],
    segments: segmentsOf(j.segments),
    cost: Number(j.usage?.cost ?? 0),
    seconds: Number(j.usage?.seconds ?? 0),
  };
}

// 回應裡的 segments → 有說話者編號、有文字、時間合理的段；沒有說話者的段不要（服務沒做說話者辨識時就是空的）
export function segmentsOf(raw: unknown): AsrSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: AsrSegment[] = [];
  for (const s of raw) {
    const start = Number(s?.start);
    const end = Number(s?.end);
    if (
      !Number.isInteger(s?.speaker) ||
      !Number.isFinite(start) ||
      !(end >= start) ||
      typeof s?.text !== 'string' ||
      !s.text.trim()
    )
      continue;
    out.push({ start, end, speaker: s.speaker, text: s.text.trim() });
  }
  return out;
}

// 辨識結果（含標點的文字 + 每個詞的時間）→ [{ ch, start, end, mark }]：每個「內容字元」一筆，mark 是它後面的標點。
// 詞可能是單一個中文字，也可能是「2024」「NCC」這種多字元的詞：多字元的詞把時間平均分給每個字元。
// 字元數對不上時（不應該發生）依比例對應，並回報 mismatch。offset 是這一段在整部影片裡的起點（秒）
export function charsFromResponse(
  text: unknown,
  words: AsrWord[],
  offset = 0,
): { chars: Required<AsrChar>[]; mismatch: number } {
  const content: { ch: string; mark: string }[] = [];
  for (const ch of String(text)) {
    if (MARKS.includes(ch)) {
      if (content.length) content[content.length - 1].mark += ch;
    } else if (!/\s/.test(ch)) content.push({ ch, mark: '' });
  }
  const timed: { ch: string; start: number; end: number }[] = [];
  for (const w of words) {
    const token = [...String(w.word ?? '')].filter((c) => !MARKS.includes(c) && !/\s/.test(c));
    token.forEach((ch, k) => {
      const span = (w.end - w.start) / token.length;
      timed.push({ ch, start: w.start + span * k, end: w.start + span * (k + 1) });
    });
  }
  let mismatch = 0;
  const out = content.map((c, i) => {
    const t =
      timed[
        timed.length === content.length
          ? i
          : Math.min(timed.length - 1, Math.floor((i * timed.length) / Math.max(1, content.length)))
      ];
    if (!t) return { ch: c.ch, start: offset, end: offset, mark: c.mark };
    if (timed.length === content.length && t.ch !== c.ch) mismatch++;
    return { ch: c.ch, start: offset + t.start, end: offset + t.end, mark: c.mark };
  });
  return {
    chars: out,
    mismatch: timed.length === content.length ? mismatch : Math.max(1, Math.abs(timed.length - content.length)),
  };
}

// 整段音訊：依 chunks 切出每一段送去辨識（最多 concurrency 個同時，結果依時間順序接起來），回傳 { chars, breaks, cost }
type ChunkLike = Pick<ChunkResult, 'text' | 'words'> & Partial<ChunkResult>;
export interface AudioOptions {
  phrases?: string[];
  concurrency?: number;
  onProgress?: (p: Progress) => void;
  onWarn?: (message: string) => void;
  signal?: AbortSignal;
  model?: string;
  request?: (wav: Buffer, opts: { phrases: string[]; signal?: AbortSignal; model?: string }) => Promise<ChunkLike>;
}

export async function transcribeAudio(
  wav: Buffer,
  chunks: Span[],
  {
    phrases = [],
    concurrency = 3,
    onProgress = () => {},
    onWarn = () => {},
    signal,
    model,
    request = transcribeChunk,
  }: AudioOptions = {},
): Promise<{ chars: AsrChar[]; breaks: Set<number>; voices: VoiceSegment[]; cost: number }> {
  // 一段失敗：其他段的請求也中止（不再花錢），等它們都停了才丟出這一段的錯誤
  let done = 0;
  let results: ChunkLike[];
  try {
    results = await pool(chunks, { concurrency, signal }, async ({ start, end }, chunkSignal) => {
      let r: ChunkLike;
      try {
        r = await request(wavSlice(wav, start, end), { phrases, signal: chunkSignal, model });
      } catch (e) {
        chunkSignal.throwIfAborted();
        const err = e as Error & { status?: number };
        throw new CloudAsrError(
          `第 ${Math.round(start)}–${Math.round(end)} 秒轉錄失敗：${err.message}`,
          err.status ?? 502,
        );
      }
      onProgress({ stage: 'chunks', done: ++done, total: chunks.length });
      return r;
    });
  } catch (e) {
    if (signal?.aborted) throw new CloudAsrError('已取消');
    throw e;
  }
  const chars: AsrChar[] = [];
  const breaks = new Set<number>(); // 每一段最後一個字的索引
  const voices: VoiceSegment[] = []; // 說話者辨識：時間換成影片裡的秒數，記下是哪一段音訊
  let cost = 0;
  results.forEach((r, i) => {
    const { chars: part, mismatch } = charsFromResponse(r.text, r.words, chunks[i].start);
    if (mismatch) onWarn(`第 ${Math.round(chunks[i].start)} 秒起的一段：文字和逐字時間有 ${mismatch} 處對不上`);
    chars.push(...part);
    if (part.length) breaks.add(chars.length - 1);
    for (const g of r.segments ?? [])
      voices.push({
        piece: i,
        voice: g.speaker,
        start: chunks[i].start + g.start,
        end: chunks[i].start + g.end,
        text: g.text,
      });
    cost += r.cost || 0;
  });
  return { chars, breaks, voices, cost };
}
