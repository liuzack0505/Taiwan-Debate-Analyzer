// 講者分段、斷句與逐字稿解析。網頁與伺服器共用（也不用任何 Node 功能）。
// 講者由使用者的換人點（marks）決定，這裡不用規則或模型切分。
import type { Candidate, Cue, Mark, Segment, Sentence, SpeakerId } from './types.ts';

export const MOD = 'mod';

export interface Turn {
  speaker: SpeakerId;
  from: number;
  to: number;
  trimmed: boolean;
}

// 連續同一位講者（而且「建議略過」狀態相同）的段落合成一個 turn。trimmed：每段 cue 是否被建議略過（可省略）
export function turns(cues: Cue[], speakers: SpeakerId[], trimmed: boolean[] = []): Turn[] {
  const out: Turn[] = [];
  for (let i = 0; i < cues.length; i++) {
    const last = out[out.length - 1];
    const tr = Boolean(trimmed[i]);
    if (last && last.speaker === speakers[i] && last.trimmed === tr) last.to = i;
    else out.push({ speaker: speakers[i], from: i, to: i, trimmed: tr });
  }
  return out;
}

// 把 segments 裡標 trimmed 的範圍標在 cue 上（不刪任何 cue，只加 trimmed / trimReason）
export function markTrimmed(cues: Cue[], segments: Pick<Segment, 'from' | 'to' | 'trimmed' | 'reason'>[] | null | undefined): Cue[] {
  const out = cues.slice();
  for (const g of segments || []) {
    if (!g.trimmed) continue;
    for (let i = g.from; i <= g.to && i < out.length; i++) out[i] = { ...out[i], trimmed: true, trimReason: g.reason || '' };
  }
  return out;
}

const isAscii = (ch: string | undefined) => /[A-Za-z0-9]/.test(ch || '');
const join = (a: string, b: string) => (a && isAscii(a.at(-1)) && isAscii(b[0]) ? `${a} ${b}` : a + b);

// 句子單位的版本：第 3 版是強標點切出的句子（切分單位那一步的起點），第 4 版是每一份分析的單位（一件事一個單位）
export const CURRENT_UNITS = 4;

// 第 3 版斷句：只在強標點（。？！）或換講者的地方切，沒有長度上限、不在逗號切；太短的單位併進同一位講者的鄰居。
// 文字本身就帶標點（來源是對照逐字稿或雲端辨識），所以不需要句尾機率。可以在這裡一次調整最短長度
export const MIN_UNIT_CHARS = 10; // 預設：不含標點，少於這麼多字的單位要併起來（設定頁的「短句併入鄰句的字數」；切分單位那一步把用到的值存在 units.json）
const STRONG_END = /[。？！!?]["”’」』）)]*$/;
const contentLen = (text: string) => [...text].filter((c) => !/[\s，。？！、；：,.?!;:]/.test(c)).length;

/** 還沒編號的句子單位 */
type Unit = Omit<Sentence, 'id' | 'idx'>;
interface Part {
  i: number;
  text: string;
  start: number;
  end: number;
  speaker: SpeakerId;
}

function buildUnitsV3(cues: Cue[], speakers: SpeakerId[], minChars = MIN_UNIT_CHARS): Unit[] {
  const raw: Unit[] = [];
  let parts: Part[] = [];
  const emit = () => {
    if (!parts.length) return;
    const text = parts.reduce((t, p) => join(t, p.text), '');
    raw.push({ speaker: parts[0].speaker, start: parts[0].start, end: parts.at(-1)!.end, text, cue: parts[0].i });
    parts = [];
  };
  for (let i = 0; i < cues.length; i++) {
    const text = cues[i].text.trim();
    if (!text) continue;
    if (parts.length && parts[0].speaker !== speakers[i]) emit();
    parts.push({ i, text, start: cues[i].start, end: cues[i].end, speaker: speakers[i] });
    if (STRONG_END.test(text)) emit();
  }
  emit();
  return mergeShort(raw, minChars);
}

// 太短的併進「下一個同一位講者的單位」；後面沒有同一位講者的單位就併進前一個；單獨一個短單位（前後都是別人）就留著
function mergeShort(raw: Unit[], minChars: number): Unit[] {
  const join2 = (a: Unit, b: Unit): Unit => ({ speaker: a.speaker, start: a.start, end: b.end, text: join(a.text, b.text), cue: a.cue });
  const out: Unit[] = [];
  let carry: Unit | null = null;
  for (let u of raw) {
    if (carry) {
      if (carry.speaker === u.speaker) u = join2(carry, u);
      else if (out.length && out.at(-1)!.speaker === carry.speaker) out[out.length - 1] = join2(out.at(-1)!, carry);
      else out.push(carry);
      carry = null;
    }
    if (contentLen(u.text) < minChars) carry = u;
    else out.push(u);
  }
  if (carry) {
    if (out.length && out.at(-1)!.speaker === carry.speaker) out[out.length - 1] = join2(out.at(-1)!, carry);
    else out.push(carry);
  }
  return out;
}

// 第 4 版：一個單位只做一件事（一個問題、一個主張或一個回答），可以跨好幾句，也可以是一句的一部分。
// 每一輪發言先用第 3 版切成句子，再由語言模型分組（伺服器的 unit-split），分組存成 groups：每個單位開頭的 cue 編號。
// 這裡只依 groups 和換講者切，再併太短的單位；沒有 groups 就和第 3 版一樣（一句一個單位）
function buildUnitsV4(cues: Cue[], speakers: SpeakerId[], groups: number[] | undefined, minChars = MIN_UNIT_CHARS): Unit[] {
  if (!groups) return buildUnitsV3(cues, speakers, minChars);
  const starts = new Set(groups);
  const raw: Unit[] = [];
  let parts: Part[] = [];
  const emit = () => {
    if (!parts.length) return;
    raw.push({ speaker: parts[0].speaker, start: parts[0].start, end: parts.at(-1)!.end, text: parts.reduce((t, p) => join(t, p.text), ''), cue: parts[0].i });
    parts = [];
  };
  for (let i = 0; i < cues.length; i++) {
    const text = cues[i].text.trim();
    if (!text) continue;
    if (parts.length && (parts[0].speaker !== speakers[i] || starts.has(i))) emit();
    parts.push({ i, text, start: cues[i].start, end: cues[i].end, speaker: speakers[i] });
  }
  emit();
  return mergeShort(raw, minChars);
}

/** 每個單位開頭的 cue 編號（第 4 版存的 groups 就是這個） */
export const unitStarts = (units: Pick<Sentence, 'cue'>[]): number[] => units.map((u) => u.cue);

export interface BuildOptions {
  /** 3：強標點切出的句子；4（預設）：依 groups 分組的單位，沒有 groups 就和第 3 版一樣 */
  version?: 3 | 4;
  groups?: number[];
  /** 少於這麼多字的單位併進鄰近的單位（預設 MIN_UNIT_CHARS） */
  minChars?: number;
}

// 斷句。version 3：強標點；version 4：一件事一個單位（依 groups）
export function buildSentences(cues: Cue[], speakers: SpeakerId[], { version = CURRENT_UNITS, groups, minChars = MIN_UNIT_CHARS }: BuildOptions = {}): Sentence[] {
  const units = version === 3 ? buildUnitsV3(cues, speakers, minChars) : buildUnitsV4(cues, speakers, groups, minChars);
  return units.map((s, idx) => ({ ...s, id: `s${idx}`, idx }));
}

// 貼上的逐字稿：支援 SRT / VTT、「[mm:ss] 文字」或純文字
const TS = /(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?/;
function toSec(t: string): number {
  const [hms, frac = '0'] = t.replace(',', '.').split('.');
  const parts = hms.split(':').map(Number);
  while (parts.length < 3) parts.unshift(0);
  return parts[0] * 3600 + parts[1] * 60 + parts[2] + Number(`0.${frac}`);
}

// 有時間的格式（SRT/VTT，或每一行都以時間開頭）→ cue 陣列；沒有時間就回 null
function parseTimed(text: string): Cue[] | null {
  const cues: Cue[] = [];
  const arrow = new RegExp(`(${TS.source})\\s*-->\\s*(${TS.source})`);
  if (arrow.test(text)) {
    for (const block of text.split(/\n\s*\n/)) {
      const lines = block.split('\n');
      const ti = lines.findIndex((l) => arrow.test(l));
      if (ti === -1) continue;
      const m = lines[ti].match(arrow)!;
      const body = lines
        .slice(ti + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (body) cues.push({ start: toSec(m[1]), end: toSec(m[3]), text: body });
    }
    return dedupeRolling(cues);
  }
  const lead = new RegExp(`^\\[?(${TS.source})\\]?\\s*(.*)$`);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.every((l) => lead.test(l))) {
    for (const l of lines) {
      const m = l.match(lead)!;
      cues.push({ start: toSec(m[1]), end: 0, text: m[3] });
    }
    for (let i = 0; i < cues.length; i++) cues[i].end = cues[i + 1]?.start ?? cues[i].start + 4;
    return cues.filter((c) => c.text);
  }
  return null;
}

export function parseTranscriptText(raw: string): Cue[] {
  const text = raw.replace(/\r/g, '').trim();
  const timed = parseTimed(text);
  if (timed) return timed;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  // 純文字沒有時間，每行假設 4 秒
  return lines.map((l, i) => ({ start: i * 4, end: i * 4 + 4, text: l }));
}

// ---- 對照逐字稿（來源表單裡選填的那一格）----

// 行首的講者標籤：第一個冒號前面的字是已知的人名（候選人或主持人，可帶頭銜：「賴清德先生：」）才去掉。
// isName 由呼叫的人給（比對名字的方式在伺服器那邊）；沒給就不去掉任何標籤
export type IsName = (label: string) => boolean;
export function stripSpeakerLabel(line: unknown, isName?: IsName): string {
  const s = String(line);
  const m = s.match(/^([^：:]{1,20})[：:]\s*/);
  return m && isName?.(m[1].replace(/\s+/g, '')) ? s.slice(m[0].length) : s;
}

// 這段文字有沒有句子標點：平均每 100 字至少 1 個句號、問號或驚嘆號（人工逐字稿約 3 個）。只有逗號不算
export function hasSentencePunctuation(text: unknown): boolean {
  const t = String(text ?? '').replace(/\s/g, '');
  if (!t) return false;
  return ((t.match(/[。？！?!]/g) || []).length * 100) / t.length >= 1;
}

export interface ParsedReference {
  cues: Cue[] | null;
  text: string;
  hasTimestamps: boolean;
}

// → { cues, text, hasTimestamps }：有時間（SRT/VTT、「[mm:ss] 文字」）時 cues 是帶時間的字幕；純文字時 cues 是 null。
// 兩種都把講者標籤（已知人名加冒號）去掉。text 是所有文字接起來（中文不加空白）
export function parseReference(raw: unknown, isName?: IsName): ParsedReference {
  const text = String(raw ?? '').replace(/\r/g, '').trim();
  if (!text) return { cues: null, text: '', hasTimestamps: false };
  const timed = parseTimed(text);
  if (timed?.length) {
    const cues = timed.map((c) => ({ ...c, text: stripSpeakerLabel(c.text.trim(), isName) })).filter((c) => c.text);
    return { cues, text: cues.map((c) => c.text).join(''), hasTimestamps: true };
  }
  const lines = text.split('\n').map((l) => stripSpeakerLabel(l.trim(), isName)).filter(Boolean);
  return { cues: null, text: lines.join(''), hasTimestamps: false };
}

// YouTube 下載的 VTT 自動字幕常有重複的滾動行
function dedupeRolling(cues: Cue[]): Cue[] {
  const out: Cue[] = [];
  for (const c of cues) {
    const prev = out[out.length - 1];
    if (prev && c.text.startsWith(prev.text)) {
      const rest = c.text.slice(prev.text.length).trim();
      if (rest) out.push({ ...c, text: rest });
    } else if (!prev || prev.text !== c.text) out.push(c);
  }
  return out;
}

export function fmtTime(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

// 影片目前時間 t 對應的字幕索引：最後一個 start <= t 的段落；t 在第一段之前回傳 -1
export function findCueIndex(cues: Pick<Cue, 'start'>[], t: number): number {
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export interface Correction {
  from: string;
  to: string;
  count?: number;
}

// 套用人名校正：只改 text，保留時間；被改過的段落留下 orig
export function applyCorrections(cues: Cue[], corrections: Correction[] | null | undefined): Cue[] {
  if (!corrections?.length) return cues;
  return cues.map((c) => {
    let t = c.text;
    for (const { from, to } of corrections) t = t.split(from).join(to);
    return t === c.text ? c : { ...c, text: t, orig: c.orig ?? c.text };
  });
}

// ---- 講者標記（marks）：使用者標記換人點，這裡換算成每個 cue 的講者與段落（網頁和伺服器共用）----

export const OTHER = 'other';
export const SKIP = 'skip'; // 標記：略過這一段（不分析，內容保留）
export const SKIP_REASON = '使用者標記略過';

// 候選人在 segments 裡的名字：第 K 位 → candidate_K（K 從 1 開始，順序同候選人清單）
export const candidateName = (k: number) => `candidate_${k}`;

// 每個 cue 的講者標記（含 skip）：第一個標記之前是主持人，標記一直延續到下一個標記
function labelsFromMarks(marks: Mark[], n: number): SpeakerId[] {
  const out: SpeakerId[] = new Array(n).fill(MOD);
  for (let k = 0; k < marks.length; k++) {
    const to = k + 1 < marks.length ? marks[k + 1].cue : n;
    for (let i = marks[k].cue; i < to; i++) out[i] = marks[k].speaker;
  }
  return out;
}

// 每個 cue 的講者 id（網頁用）：略過的 cue 當成 other（分析時另外用 trimmed 排除）
export const speakersFromMarks = (marks: Mark[], n: number): SpeakerId[] => labelsFromMarks(marks, n).map((l) => (l === SKIP ? OTHER : l));

// 段落（turn）：連續、不重疊、涵蓋所有 cue；時間由 cue 算。回傳 [{ state, speaker, from, to, time, trimmed, reason, note }]
// speaker：host / other / candidate_K（K = candidates 裡的順序）；略過的段落是 other + trimmed + SKIP_REASON
export function segmentsFromMarks(marks: Mark[], candidates: Pick<Candidate, 'id'>[], cues: Cue[]): Segment[] {
  const n = cues.length;
  if (!n) return [];
  const endOf = (i: number) => cues[i + 1]?.start ?? cues[i].end ?? cues[i].start;
  const nameOf = (label: SpeakerId) => {
    if (label === MOD) return 'host';
    if (label === OTHER || label === SKIP) return OTHER;
    const k = candidates.findIndex((c) => c.id === label);
    if (k < 0) throw new Error(`未知的講者「${label}」`);
    return candidateName(k + 1);
  };
  const labels = labelsFromMarks(marks, n);
  const out: { speaker: string; from: number; to: number; trimmed: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const trimmed = labels[i] === SKIP;
    const speaker = nameOf(labels[i]);
    const last = out.at(-1);
    if (last && last.speaker === speaker && last.trimmed === trimmed) last.to = i;
    else out.push({ speaker, from: i, to: i, trimmed });
  }
  return out.map((g, k) => ({
    state: k + 1,
    speaker: g.speaker,
    from: g.from,
    to: g.to,
    time: { start: cues[g.from].start, end: endOf(g.to) },
    trimmed: g.trimmed,
    reason: g.trimmed ? SKIP_REASON : null,
    note: null,
  }));
}

export const trimmedSeconds = (segments: Pick<Segment, 'trimmed' | 'time'>[]): number =>
  Math.round(segments.filter((g) => g.trimmed).reduce((sum, g) => sum + Math.max(0, g.time.end - g.time.start), 0));

// 每個 cue 是否被略過（段落的 trimmed）
export function trimmedFlags(segments: Pick<Segment, 'from' | 'to' | 'trimmed'>[] | null | undefined, n: number): boolean[] {
  const out: boolean[] = new Array(n).fill(false);
  for (const g of segments || []) if (g.trimmed) for (let i = g.from; i <= g.to && i < n; i++) out[i] = true;
  return out;
}

// 從每個 cue 的講者與略過旗標算出換人點（範例資料存的講者沒有 marks；測試也用它做 marks）。略過的 cue 變成 skip
export function marksFromSpeakers(speakers: SpeakerId[], trimmed: boolean[] = []): Mark[] {
  const out: Mark[] = [];
  let prev: SpeakerId = MOD;
  speakers.forEach((sp, i) => {
    const label = trimmed[i] ? SKIP : sp;
    if (label !== prev) out.push({ cue: i, speaker: label });
    prev = label;
  });
  return out;
}

// 換人點（marks）的整理：依位置排序，拿掉和前一段講者一樣（沒有意義）的點。回傳新的陣列
export function tidyMarks<M extends Mark>(marks: M[]): M[] {
  let prev: SpeakerId = MOD;
  // 不知道是誰的建議一定留著（還要使用者選），它後面的點也不算重複
  return [...marks].sort((a, b) => a.cue - b.cue).filter((m) => (m.unknown ? ((prev = ''), true) : m.speaker !== prev ? ((prev = m.speaker), true) : false));
}

// 使用者在第 i 句放一個換人點：這一句開始是 speaker，前面的句子不變，到下一個換人點為止都是 speaker；
// 這一句已經是換人點就改那個點的講者（建議和「不知道是誰」的旗標也拿掉）。這一句本來就是 speaker 就不動（回傳同一個陣列）；
// 不知道是誰的點選了任何講者（包括本來記的「其他」）都算選好了
export function placeTurnPoint(marks: Mark[], n: number, i: number, speaker: SpeakerId): Mark[] {
  const at = marks.find((m) => m.cue === i);
  if (at ? at.speaker === speaker && !at.unknown : labelsFromMarks(marks, n)[i] === speaker) return marks;
  return tidyMarks(at ? marks.map((m) => (m === at ? { cue: i, speaker } : m)) : [...marks, { cue: i, speaker }]);
}

// 取消第 i 句的換人點：這一段併入前一段
export const removeTurnPoint = (marks: Mark[], i: number): Mark[] => tidyMarks(marks.filter((m) => m.cue !== i));

// 換人點 cue 可以移動的範圍：要停在前一個換人點（沒有就是第 0 句）之後、下一個換人點（沒有就是結尾）之前。第 0 句的點（一開始是誰）不能移動
export function turnPointRange(marks: Mark[], n: number, cue: number): { lo: number; hi: number } | null {
  const k = marks.findIndex((m) => m.cue === cue);
  if (k < 0 || cue === 0) return null;
  return { lo: k > 0 ? marks[k - 1].cue : 0, hi: k + 1 < marks.length ? marks[k + 1].cue : n };
}

// 把第 from 句的換人點移到第 to 句（講者不變；建議的旗標拿掉，但不知道是誰的點移了還是要選講者）。to 超出範圍、不是換人點、位置沒變就不動（回傳同一個陣列）
export function moveTurnPoint(marks: Mark[], n: number, from: number, to: number): Mark[] {
  const r = turnPointRange(marks, n, from);
  if (!r || to === from || to <= r.lo || to >= r.hi) return marks;
  return tidyMarks(marks.map((m) => (m.cue === from ? (m.unknown ? { cue: to, speaker: m.speaker, suggested: true, unknown: true } : { cue: to, speaker: m.speaker }) : m)));
}
