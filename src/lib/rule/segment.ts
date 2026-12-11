import type { Cue } from '#lib/definition/type/cue.ts';
import type { Candidate, Mark, Segment, SpeakerId } from '#lib/definition/type/speaker.ts';
import type { Sentence } from '#lib/definition/type/unit.ts';

export const MOD = 'mod';

export function markTrimmed(
  cues: Cue[],
  segments: Pick<Segment, 'from' | 'to' | 'trimmed' | 'reason'>[] | null | undefined,
): Cue[] {
  const out = cues.slice();
  for (const g of segments || []) {
    if (!g.trimmed) continue;
    for (let i = g.from; i <= g.to && i < out.length; i++)
      out[i] = { ...out[i], trimmed: true, trimReason: g.reason || '' };
  }
  return out;
}

const isAscii = (ch: string | undefined) => /[A-Za-z0-9]/.test(ch || '');
const join = (a: string, b: string) => (a && isAscii(a.at(-1)) && isAscii(b[0]) ? `${a} ${b}` : a + b);

export const CURRENT_UNITS = 4;

export const MIN_UNIT_CHARS = 10;
const STRONG_END = /[。？！!?]["”’」』）)]*$/;
const contentLen = (text: string) => [...text].filter((c) => !/[\s，。？！、；：,.?!;:]/.test(c)).length;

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

function mergeShort(raw: Unit[], minChars: number): Unit[] {
  const join2 = (a: Unit, b: Unit): Unit => ({
    speaker: a.speaker,
    start: a.start,
    end: b.end,
    text: join(a.text, b.text),
    cue: a.cue,
  });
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

function buildUnitsV4(
  cues: Cue[],
  speakers: SpeakerId[],
  groups: number[] | undefined,
  minChars = MIN_UNIT_CHARS,
): Unit[] {
  if (!groups) return buildUnitsV3(cues, speakers, minChars);
  const starts = new Set(groups);
  const raw: Unit[] = [];
  let parts: Part[] = [];
  const emit = () => {
    if (!parts.length) return;
    raw.push({
      speaker: parts[0].speaker,
      start: parts[0].start,
      end: parts.at(-1)!.end,
      text: parts.reduce((t, p) => join(t, p.text), ''),
      cue: parts[0].i,
    });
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

export const unitStarts = (units: Pick<Sentence, 'cue'>[]): number[] => units.map((u) => u.cue);

export interface BuildOptions {
  version?: 3 | 4;
  groups?: number[];
  minChars?: number;
}

export function buildSentences(
  cues: Cue[],
  speakers: SpeakerId[],
  { version = CURRENT_UNITS, groups, minChars = MIN_UNIT_CHARS }: BuildOptions = {},
): Sentence[] {
  const units = version === 3 ? buildUnitsV3(cues, speakers, minChars) : buildUnitsV4(cues, speakers, groups, minChars);
  return units.map((s, idx) => ({ ...s, id: `s${idx}`, idx }));
}

const TS = /(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?/;
function toSec(t: string): number {
  const [hms, frac = '0'] = t.replace(',', '.').split('.');
  const parts = hms.split(':').map(Number);
  while (parts.length < 3) parts.unshift(0);
  return parts[0] * 3600 + parts[1] * 60 + parts[2] + Number(`0.${frac}`);
}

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
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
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
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  // 純文字沒有時間，每行假設 4 秒
  return lines.map((l, i) => ({ start: i * 4, end: i * 4 + 4, text: l }));
}

export type IsName = (label: string) => boolean;
export function stripSpeakerLabel(line: unknown, isName?: IsName): string {
  const s = String(line);
  const m = s.match(/^([^：:]{1,20})[：:]\s*/);
  return m && isName?.(m[1].replace(/\s+/g, '')) ? s.slice(m[0].length) : s;
}

// 平均每 100 字至少 1 個句號、問號或驚嘆號（人工逐字稿約 3 個）。只有逗號不算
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

export function parseReference(raw: unknown, isName?: IsName): ParsedReference {
  const text = String(raw ?? '')
    .replace(/\r/g, '')
    .trim();
  if (!text) return { cues: null, text: '', hasTimestamps: false };
  const timed = parseTimed(text);
  if (timed?.length) {
    const cues = timed.map((c) => ({ ...c, text: stripSpeakerLabel(c.text.trim(), isName) })).filter((c) => c.text);
    return { cues, text: cues.map((c) => c.text).join(''), hasTimestamps: true };
  }
  const lines = text
    .split('\n')
    .map((l) => stripSpeakerLabel(l.trim(), isName))
    .filter(Boolean);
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

export const OTHER = 'other';
export const SKIP = 'skip';
export const SKIP_REASON = '使用者標記略過';

export const candidateName = (k: number) => `candidate_${k}`;

function labelsFromMarks(marks: Mark[], n: number): SpeakerId[] {
  const out: SpeakerId[] = new Array(n).fill(MOD);
  for (let k = 0; k < marks.length; k++) {
    const to = k + 1 < marks.length ? marks[k + 1].cue : n;
    for (let i = marks[k].cue; i < to; i++) out[i] = marks[k].speaker;
  }
  return out;
}

// 略過的 cue 當成 other（分析時另外用 trimmed 排除）
export const speakersFromMarks = (marks: Mark[], n: number): SpeakerId[] =>
  labelsFromMarks(marks, n).map((l) => (l === SKIP ? OTHER : l));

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

export function trimmedFlags(
  segments: Pick<Segment, 'from' | 'to' | 'trimmed'>[] | null | undefined,
  n: number,
): boolean[] {
  const out: boolean[] = new Array(n).fill(false);
  for (const g of segments || []) if (g.trimmed) for (let i = g.from; i <= g.to && i < n; i++) out[i] = true;
  return out;
}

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

export function tidyMarks<M extends Mark>(marks: M[]): M[] {
  let prev: SpeakerId = MOD;
  // 不知道是誰的建議一定留著（還要使用者選），它後面的點也不算重複
  return [...marks]
    .sort((a, b) => a.cue - b.cue)
    .filter((m) => (m.unknown ? ((prev = ''), true) : m.speaker !== prev ? ((prev = m.speaker), true) : false));
}

// 不知道是誰的點選了任何講者（包括本來記的「其他」）都算選好了
export function placeTurnPoint(marks: Mark[], n: number, i: number, speaker: SpeakerId): Mark[] {
  const at = marks.find((m) => m.cue === i);
  if (at ? at.speaker === speaker && !at.unknown : labelsFromMarks(marks, n)[i] === speaker) return marks;
  return tidyMarks(at ? marks.map((m) => (m === at ? { cue: i, speaker } : m)) : [...marks, { cue: i, speaker }]);
}

export const removeTurnPoint = (marks: Mark[], i: number): Mark[] => tidyMarks(marks.filter((m) => m.cue !== i));

export function turnPointRange(marks: Mark[], n: number, cue: number): { lo: number; hi: number } | null {
  const k = marks.findIndex((m) => m.cue === cue);
  if (k < 0 || cue === 0) return null;
  return { lo: k > 0 ? marks[k - 1].cue : 0, hi: k + 1 < marks.length ? marks[k + 1].cue : n };
}

// 建議的旗標拿掉，但不知道是誰的點移了還是要選講者
export function moveTurnPoint(marks: Mark[], n: number, from: number, to: number): Mark[] {
  const r = turnPointRange(marks, n, from);
  if (!r || to === from || to <= r.lo || to >= r.hi) return marks;
  return tidyMarks(
    marks.map((m) =>
      m.cue === from
        ? m.unknown
          ? { cue: to, speaker: m.speaker, suggested: true, unknown: true }
          : { cue: to, speaker: m.speaker }
        : m,
    ),
  );
}
