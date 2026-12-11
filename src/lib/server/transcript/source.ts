// 來源合併：文字、時間、標點各取最好的來源。
//   文字：有對照逐字稿就用它，沒有就用雲端辨識的文字；
//   時間：對照逐字稿有時間就用它（cue 裡面依字數內插），否則用雲端每個字的時間（兩份文字逐字對齊）；
//   標點：對照逐字稿有句子標點就用它，否則用雲端辨識的標點。
// 雲端那邊是 { chars: [{ ch, start, end, mark }], breaks }（簡體）；對照逐字稿是 parseReference 的結果（再加上 hasPunctuation）。
import { mockMode } from '../model-call.ts';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hasSentencePunctuation, parseReference, type ParsedReference } from '#lib/rule/segment.ts';
import type { Cue, VoiceSegment } from '#lib/definition/type/cue.ts';
import type { Progress } from '#lib/definition/type/run.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import { alignChars } from './align.ts';
import {
  buildKeywordHints,
  CloudAsrError,
  detectSilences,
  MARKS,
  planChunks,
  STRONG_MARKS,
  toWav,
  transcribeAudio,
  transcribeModel,
  wavSeconds,
  type AudioOptions,
} from './cloud-asr.ts';
import { settingNum } from '../settings.ts';
import { cuesFromChars, toTraditional, type AsrChar } from './cues.ts';
import { getVideoMeta, type VideoMeta } from '../youtube/videometa.ts';
import { parseVideoId } from '#lib/rule/youtube.ts';
import { stripHonorific } from '../speakers/speaker-marks.ts';
import { downloadAudio } from '../youtube/ytdlp.ts';

type OnProgress = (p: Progress) => void;
interface StreamChar {
  ch: string;
  mark: string;
  cue: number;
}
interface Times {
  start: number;
  end: number;
}
export interface CloudResult {
  chars: AsrChar[];
  breaks: Set<number>;
}
export type Via = 'cloud' | 'reference' | 'cloud+reference';

const CJK = '[\\u3400-\\u9fff]';
// 中文後面的半形標點當成全形（「好,」→「好，」）；數字裡的 2.5、英文縮寫不受影響
export function normalizeMarks(text: unknown): string {
  return String(text)
    .replace(new RegExp(`(${CJK})\\s*,`, 'g'), '$1，')
    .replace(new RegExp(`(${CJK})\\s*;`, 'g'), '$1；')
    .replace(new RegExp(`(${CJK})\\s*:`, 'g'), '$1：')
    .replace(new RegExp(`(${CJK})\\s*\\?`, 'g'), '$1？')
    .replace(new RegExp(`(${CJK})\\s*!`, 'g'), '$1！')
    .replace(new RegExp(`(${CJK})\\s*\\.(?!\\d)`, 'g'), '$1。');
}

// 一段文字 → [{ ch, mark, cue }]：每個內容字元一筆，後面的標點記在 mark（空白不算內容）
function streamOf(text: string, cue: number, out: StreamChar[]): void {
  for (const ch of normalizeMarks(text)) {
    if (MARKS.includes(ch)) {
      if (out.length && out[out.length - 1].cue === cue) out[out.length - 1].mark += ch;
    } else if (!/\s/.test(ch)) out.push({ ch, mark: '', cue });
  }
}

const hasStrong = (m: string) => [...m].some((c) => STRONG_MARKS.includes(c));
const strongest = (a: string, b: string) => (!a ? b : !b ? a : hasStrong(b) && !hasStrong(a) ? b : a);

// 內容字元 i 在它所屬的 cue 裡依字數分到的時間
function timesFromCues(ref: ParsedReference, stream: StreamChar[]): Times[] {
  const times: Times[] = new Array(stream.length);
  const byCue = new Map<number, number[]>();
  stream.forEach((s, i) => byCue.set(s.cue, [...(byCue.get(s.cue) ?? []), i]));
  for (const [cue, idx] of byCue) {
    const { start, end } = ref.cues![cue];
    idx.forEach(
      (i, k) =>
        (times[i] = {
          start: start + ((end - start) * k) / idx.length,
          end: start + ((end - start) * (k + 1)) / idx.length,
        }),
    );
  }
  return times;
}

// 對得上的字用雲端的時間；對不上的在前後對得上的字之間平均分配；最前面／最後面的依雲端平均每字的時間往外推
function timesFromCloud(map: Int32Array, cloudChars: AsrChar[]): Times[] {
  const n = map.length;
  const total = cloudChars.length ? cloudChars[cloudChars.length - 1].end - cloudChars[0].start : 0;
  const dur = cloudChars.length ? total / cloudChars.length : 0.2;
  const times: (Times | null)[] = Array.from(map, (j) =>
    j >= 0 ? { start: cloudChars[j].start, end: cloudChars[j].end } : null,
  );
  if (!times.some(Boolean)) {
    // 一個字都對不上：整段平均分在雲端的時間範圍
    const t0 = cloudChars[0]?.start ?? 0;
    return times.map((_, i) => ({ start: t0 + (total * i) / n, end: t0 + (total * (i + 1)) / n }));
  }
  for (let i = 0; i < n; ) {
    if (times[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && !times[j]) j++;
    const len = j - i;
    const left = i > 0 ? times[i - 1]!.end : Math.max(0, times[j]!.start - len * dur);
    const right = j < n ? times[j]!.start : times[i - 1]!.end + len * dur;
    for (let k = 0; k < len; k++)
      times[i + k] = { start: left + ((right - left) * k) / len, end: left + ((right - left) * (k + 1)) / len };
    i = j;
  }
  // 時間只能往後走
  let last = 0;
  for (const t of times as Times[]) {
    t.start = Math.max(t.start, last);
    t.end = Math.max(t.end, t.start);
    last = t.start;
  }
  return times as Times[];
}

// 雲端的標點放到對照文字上：標點在雲端哪個字後面，就放在對上的那個字後面（那個字沒對上就放在前面最近對上的字後面）
function marksFromCloud(map: Int32Array, cloudChars: AsrChar[], n: number): string[] {
  const inv = new Map<number, number>();
  map.forEach((j, i) => j >= 0 && inv.set(j, i));
  const marks: string[] = new Array(n).fill('');
  let lastRef = -1;
  cloudChars.forEach((c, j) => {
    if (inv.has(j)) lastRef = inv.get(j)!;
    if (c.mark && lastRef >= 0) marks[lastRef] = strongest(marks[lastRef], c.mark);
  });
  return marks;
}

// reference：null，或 { cues, text, hasTimestamps }（parseReference）。cloud：null，或 { chars, breaks }。
// 回傳 { cues: [{ start, end, text }], via: 'cloud' | 'reference' | 'cloud+reference' }。
// 雲端文字是簡體，只有「文字用雲端的」時才轉成繁體（對照逐字稿的文字照原樣保留）
export function mergeSources(
  reference: ParsedReference | null,
  cloud: CloudResult | null,
  { convert = toTraditional }: { convert?: (t: string) => string } = {},
): { cues: Cue[]; via: Via } {
  const ref = reference && reference.text ? reference : null;
  if (!ref) {
    if (!cloud) throw new Error('沒有逐字稿也沒有語音辨識結果');
    return { cues: cuesFromChars(cloud.chars, { breaks: cloud.breaks, convert }), via: 'cloud' };
  }
  const punctuated = hasSentencePunctuation(ref.text);
  if (!cloud && !(ref.hasTimestamps && punctuated)) throw new Error('對照逐字稿缺時間或標點，需要語音辨識結果');

  const stream: StreamChar[] = [];
  if (ref.hasTimestamps) ref.cues!.forEach((c, i) => streamOf(c.text, i, stream));
  else streamOf(ref.text, 0, stream);
  if (!stream.length) throw new Error('對照逐字稿沒有文字');

  let map: Int32Array | null = null;
  if (cloud) {
    const cloudTrad = cloud.chars.map((c) => [...toTraditional(c.ch)][0] ?? c.ch);
    map = alignChars(stream.map((s) => s.ch).join(''), cloudTrad.join(''));
  }
  const times = ref.hasTimestamps ? timesFromCues(ref, stream) : timesFromCloud(map!, cloud!.chars);
  const marks = punctuated ? stream.map((s) => s.mark) : marksFromCloud(map!, cloud!.chars, stream.length);
  const chars = stream.map((s, i) => ({ ch: s.ch, start: times[i].start, end: times[i].end, mark: marks[i] }));
  // 對照逐字稿的每個 cue 結尾都要結束 cue（沒有標點也一樣）
  const breaks = new Set<number>();
  if (ref.hasTimestamps)
    stream.forEach((s, i) => (i + 1 === stream.length || stream[i + 1].cue !== s.cue) && breaks.add(i));
  return {
    cues: cuesFromChars(chars, { breaks }),
    via: ref.hasTimestamps && punctuated ? 'reference' : 'cloud+reference',
  };
}

// ---- 整個來源流程 ----

// 預設的下載：yt-dlp 抓音訊，再轉成 16 kHz 單聲道 wav，回傳 wav 路徑。DEBATE_TEST_AUDIO 只給測試用（直接拿這個檔案轉，不連網）
export async function downloadWav(
  videoId: string,
  dir: string,
  { onProgress = () => {}, signal }: { onProgress?: OnProgress; signal?: AbortSignal } = {},
): Promise<string> {
  const out = path.join(dir, 'audio.wav');
  if (process.env.DEBATE_TEST_AUDIO) {
    await toWav(process.env.DEBATE_TEST_AUDIO, out, { signal });
    return out;
  }
  let source: string;
  try {
    source = await downloadAudio(videoId, dir, { onProgress, signal });
  } catch (e) {
    throw new CloudAsrError(signal?.aborted ? '已取消' : `音訊下載失敗：${(e as Error).message}`);
  }
  try {
    await toWav(source, out, { signal });
  } catch (e) {
    throw new CloudAsrError(signal?.aborted ? '已取消' : `音訊轉檔失敗：${(e as Error).message}`);
  }
  rm(source, { force: true }).catch(() => {});
  return out;
}

// 影片網址 + 選填的對照逐字稿 + 使用者確認過的候選人 → { videoId, title, cues, via, cost, reference }。
// 對照逐字稿同時有時間和句子標點才不下載音訊、不呼叫辨識；其餘情況都先把音訊辨識出來。
// download / request / getMeta 是測試用的注入點
export interface TranscriptOptions {
  url: unknown;
  reference?: string | null;
  candidates?: Pick<Candidate, 'name'>[];
  moderator?: string | null;
  download?: typeof downloadWav;
  request?: AudioOptions['request'];
  getMeta?: (videoId: string) => Promise<VideoMeta | null>;
  onProgress?: OnProgress;
  onWarn?: (message: string) => void;
  signal?: AbortSignal;
}
export interface TranscriptResult {
  videoId: string;
  title: string | null;
  cues: Cue[];
  via: Via;
  /** 雲端轉錄的說話者辨識（繁體）；沒有轉錄音訊就是空的 */
  voices: VoiceSegment[];
  cost: number;
  reference: { timestamps: boolean; punctuation: boolean } | null;
}

export async function buildTranscript({
  url,
  reference = '',
  candidates = [],
  moderator = null,
  download = downloadWav,
  request,
  getMeta = getVideoMeta,
  onProgress = () => {},
  onWarn = (m) => console.warn(`[cloud-asr] ${m}`),
  signal,
}: TranscriptOptions): Promise<TranscriptResult> {
  const videoId = parseVideoId(url);
  if (!videoId) throw Object.assign(new Error('看不出這是 YouTube 影片網址'), { status: 400 });
  const meta = await getMeta(videoId);
  const names = new Set([...candidates.map((c) => c.name), moderator].filter(Boolean).map((n) => stripHonorific(n)));
  const parsed = String(reference ?? '').trim()
    ? parseReference(reference, (label) => names.has(stripHonorific(label)))
    : null;
  const ref = parsed?.text ? parsed : null;
  const punctuated = ref ? hasSentencePunctuation(ref.text) : false;

  let cloud: CloudResult | null = null;
  let voices: VoiceSegment[] = [];
  let cost = 0;
  if (!(ref && ref.hasTimestamps && punctuated)) {
    // 模擬模式（MOCK=1）不送要付費的請求：要語音辨識就不能做（對照逐字稿有時間和標點時用不到聲音，照樣可以）
    if (mockMode())
      throw new CloudAsrError('模擬模式（MOCK=1）不送語音辨識：請貼上有時間和標點的對照逐字稿，或關掉模擬模式');
    const dir = await mkdtemp(path.join(tmpdir(), 'debate-audio-'));
    try {
      const wavFile = await download(videoId, dir, { onProgress, signal });
      if (signal?.aborted) throw new CloudAsrError('已取消');
      const wav = await readFile(wavFile);
      const silences = await detectSilences(wavFile, { signal }).catch(() => []); // 找不到安靜的地方就用固定長度切
      if (signal?.aborted) throw new CloudAsrError('已取消');
      // 轉錄開始時讀設定（設定頁存的值）：每段多長、關鍵字最多幾個、用哪個模型；轉到一半改了也不換
      const chunks = planChunks(silences, wavSeconds(wav), { target: settingNum('CHUNK_SECONDS') });
      onProgress({ stage: 'chunks', done: 0, total: chunks.length });
      const r = await transcribeAudio(wav, chunks, {
        phrases: buildKeywordHints({ candidates, moderator, max: settingNum('ASR_KEYWORD_MAX') }),
        model: transcribeModel(),
        onProgress,
        onWarn,
        signal,
        ...(request ? { request } : {}),
      });
      cloud = { chars: r.chars, breaks: r.breaks };
      voices = r.voices.map((v) => ({ ...v, text: toTraditional(v.text) })); // 說話者辨識的文字也轉成繁體（對照逐字稿時也留著）
      cost = r.cost;
    } finally {
      rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
  if (ref && cloud) onProgress({ stage: 'align' });
  const { cues, via } = mergeSources(ref, cloud);
  if (!cues.length) throw new CloudAsrError('語音辨識沒有辨識出任何文字');
  return {
    videoId,
    title: meta?.title || null,
    cues,
    via,
    voices,
    cost,
    reference: ref ? { timestamps: ref.hasTimestamps, punctuation: punctuated } : null,
  };
}
