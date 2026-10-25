import { getInnertube } from './innertube.js';
import { YoutubeTranscript } from 'youtube-transcript';
import { isSupported as whisperSupported, transcribeVideo } from './whisper.js';

const PREFERRED = ['zh-TW', 'zh-Hant', 'zh', 'zh-HK', 'zh-Hans', 'zh-CN'];

export function parseVideoId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1, 12);
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/\/(?:live|shorts|embed)\/([\w-]{11})/);
    if (m) return m[1];
  } catch {}
  return null;
}

// tracks: youtubei.js caption_tracks（kind === 'asr' 為自動字幕）
export function chooseTrack(tracks) {
  const manual = tracks.filter((t) => t.kind !== 'asr');
  const auto = tracks.filter((t) => t.kind === 'asr');
  const find = (list, l) => list.find((t) => t.language_code === l);
  for (const l of PREFERRED) {
    const t = find(manual, l);
    if (t) return { track: t, lang: l, auto: false };
  }
  const zhManual = manual.find((t) => t.language_code.startsWith('zh'));
  if (zhManual) return { track: zhManual, lang: zhManual.language_code, auto: false };
  // 自動字幕：優先選原始語言，不用機器翻譯版本（base_url 不帶 tlang）
  for (const l of PREFERRED) {
    const t = find(auto, l);
    if (t) return { track: t, lang: l, auto: true };
  }
  const zhAuto = auto.find((t) => t.language_code.startsWith('zh'));
  if (zhAuto) return { track: zhAuto, lang: zhAuto.language_code, auto: true };
  if (manual.length) return { track: manual[0], lang: manual[0].language_code, auto: false };
  return null;
}

function parseJson3(json) {
  const cues = [];
  for (const ev of json.events || []) {
    if (!ev.segs || ev.aAppend) continue;
    const text = ev.segs.map((s) => s.utf8 || '').join('').replace(/\s*\n\s*/g, ' ').trim();
    if (!text) continue;
    const start = (ev.tStartMs || 0) / 1000;
    cues.push({ start, end: start + (ev.dDurationMs || 0) / 1000, text });
  }
  for (let i = 0; i < cues.length - 1; i++) cues[i].end = Math.min(cues[i].end, cues[i + 1].start);
  return cues;
}

// WEB 用戶端目前拿不到字幕清單，IOS / ANDROID 可以
const CLIENTS = ['IOS', 'ANDROID'];

async function viaYoutubei(videoId) {
  const yt = await getInnertube();
  let lastErr;
  for (const client of CLIENTS) {
    try {
      const info = await yt.getInfo(videoId, { client });
      const choice = chooseTrack(info.captions?.caption_tracks || []);
      // 影片資訊取得成功但沒有字幕軌，就是真的沒有字幕，不用再換其他來源確認
      if (!choice) throw Object.assign(new Error('這部影片沒有任何字幕或自動字幕'), { noCaptions: true });
      const url = new URL(choice.track.base_url);
      url.searchParams.set('fmt', 'json3');
      const res = await fetch(url);
      if (!res.ok) throw new Error(`字幕下載失敗 (${res.status})`);
      const cues = parseJson3(JSON.parse(await res.text()));
      return { title: info.basic_info?.title, lang: choice.lang, auto: choice.auto, cues, via: 'youtubei.js' };
    } catch (e) {
      if (e.noCaptions) throw e;
      lastErr = e;
    }
  }
  throw lastErr;
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

async function viaNpm(videoId) {
  let lastErr;
  for (const lang of [...PREFERRED, undefined]) {
    try {
      const rows = await YoutubeTranscript.fetchTranscript(videoId, lang ? { lang } : undefined);
      if (!rows.length) continue;
      // 套件依字幕格式回傳毫秒或秒，用長度中位數判斷
      const durs = rows.map((r) => r.duration).sort((a, b) => a - b);
      const k = durs[Math.floor(durs.length / 2)] > 50 ? 1000 : 1;
      const cues = rows
        .map((r) => ({ start: r.offset / k, end: (r.offset + r.duration) / k, text: decodeEntities(r.text).trim() }))
        .filter((c) => c.text);
      return { title: null, lang: rows[0].lang || lang || '?', auto: null, cues, via: 'youtube-transcript' };
    } catch (e) {
      lastErr = e;
      if (!/Available languages/.test(e.message)) break;
    }
  }
  throw lastErr || new Error('找不到字幕');
}

// 要用 Whisper 才需要人名提示（有字幕的影片不用多一次模型呼叫）。names 直接給，或由 getNames(videoId, signal) 現場找；
// 找不到、沒有金鑰、出任何錯，都只是少了提示，不影響轉錄。
export async function whisperNames({ names, getNames, signal }, videoId) {
  if (Array.isArray(names) && names.length) return names;
  if (typeof getNames !== 'function') return [];
  try {
    const found = await getNames(videoId, signal);
    return Array.isArray(found) ? found.filter((n) => typeof n === 'string' && n.trim()) : [];
  } catch {
    return [];
  }
}

export async function viaWhisper(videoId, opts, deps = { transcribeVideo, fetchTitle }) {
  const { onProgress, signal } = opts;
  onProgress?.({ stage: 'nocaptions' });
  const title = await deps.fetchTitle(videoId);
  const names = await whisperNames(opts, videoId);
  if (names.length) onProgress?.({ stage: 'names', names });
  const r = await deps.transcribeVideo(videoId, { title, names, onProgress, signal });
  return { title, ...r };
}

async function fetchTitle(videoId) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${videoId}`);
    return r.ok ? (await r.json()).title : null;
  } catch {
    return null;
  }
}

// 依序嘗試各來源。某個來源確定「這部影片沒有字幕」（noCaptions）時，其他字幕來源不必再問一次，直接跳到語音轉文字
export async function runSources(videoId, sources, opts = {}) {
  const errors = [];
  let noCaptions = false;
  for (const { label, fn, captions = true } of sources) {
    if (noCaptions && captions) continue;
    try {
      const r = await fn(videoId);
      if (!r.cues.length) throw new Error('字幕是空的');
      return { videoId, ...r, title: r.title || (await fetchTitle(videoId)) };
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      if (e.noCaptions) noCaptions = true;
      errors.push(`${label}：${e.message}`);
    }
  }
  const hint = whisperSupported() ? '' : '。可以改用「貼上逐字稿」分頁';
  throw Object.assign(new Error(`抓不到字幕。${errors.join('；')}${hint}`), { status: 502 });
}

// opts.onProgress / opts.signal / opts.names / opts.getNames 只在需要語音轉文字（耗時較久）時使用
export async function fetchTranscript(input, opts = {}) {
  const videoId = parseVideoId(input);
  if (!videoId) throw Object.assign(new Error('看不出這是 YouTube 影片網址'), { status: 400 });
  return runSources(
    videoId,
    [
      { label: 'youtubei.js', fn: viaYoutubei },
      { label: 'youtube-transcript', fn: viaNpm },
      { label: '語音轉文字', fn: (id) => viaWhisper(id, opts), captions: false },
    ],
    opts
  );
}
