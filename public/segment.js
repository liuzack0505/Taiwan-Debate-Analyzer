// 講者分段、斷句與逐字稿解析。瀏覽器與 Node 都能 import（方便測試）。
// 講者由伺服器的 LLM 判斷（lib/speakers.js），這裡不再用規則切分。

export const MOD = 'mod';

// 連續同一位講者（而且「建議略過」狀態相同）的段落合成一個 turn。trimmed：每段 cue 是否被建議略過（可省略）
export function turns(cues, speakers, trimmed = []) {
  const out = [];
  for (let i = 0; i < cues.length; i++) {
    const last = out[out.length - 1];
    const tr = Boolean(trimmed[i]);
    if (last && last.speaker === speakers[i] && last.trimmed === tr) last.to = i;
    else out.push({ speaker: speakers[i], from: i, to: i, trimmed: tr });
  }
  return out;
}

// 把 segments 裡標 trimmed 的範圍標在 cue 上（不刪任何 cue，只加 trimmed / trimReason）
export function markTrimmed(cues, segments) {
  const out = cues.slice();
  for (const g of segments || []) {
    if (!g.trimmed) continue;
    for (let i = g.from; i <= g.to && i < out.length; i++) out[i] = { ...out[i], trimmed: true, trimReason: g.reason || '' };
  }
  return out;
}

const TERMINAL = /[。！？!?；;]$/;
const isAscii = (ch) => /[A-Za-z0-9]/.test(ch || '');
const join = (a, b) => (a && isAscii(a.at(-1)) && isAscii(b[0]) ? `${a} ${b}` : a + b);

// 斷句：有標點就依標點；自動字幕通常沒有標點，就依停頓與長度切
export function buildSentences(cues, speakers, { gap = 0.9, soft = 70, hard = 100 } = {}) {
  const out = [];
  let buf = null;
  const flush = () => {
    if (buf && buf.text.trim()) out.push(buf);
    buf = null;
  };
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const text = cue.text.trim();
    if (!text) continue;
    if (buf && buf.speaker !== speakers[i]) flush();
    if (buf && cue.start - buf.end > gap && buf.text.length >= 10) flush();
    for (const piece of text.split(/(?<=[。！？!?；;])/)) {
      if (!piece.trim()) continue;
      if (!buf) buf = { speaker: speakers[i], start: cue.start, end: cue.end, text: '', cue: i };
      buf.text = join(buf.text, piece.trim());
      buf.end = cue.end;
      if (TERMINAL.test(piece.trim())) flush();
      else if (buf.text.length >= soft) {
        const cut = Math.max(buf.text.lastIndexOf('，'), buf.text.lastIndexOf(','));
        if (cut >= 20 && cut < buf.text.length - 1) {
          const rest = buf.text.slice(cut + 1);
          buf.text = buf.text.slice(0, cut + 1);
          const sp = buf.speaker;
          flush();
          buf = { speaker: sp, start: cue.start, end: cue.end, text: rest, cue: i };
        } else if (buf.text.length >= hard) flush();
      }
    }
  }
  flush();
  return out.map((s, idx) => ({ ...s, id: `s${idx}`, idx }));
}

// 貼上的逐字稿：支援 SRT / VTT、「[mm:ss] 文字」或純文字
const TS = /(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?/;
function toSec(t) {
  const [hms, frac = '0'] = t.replace(',', '.').split('.');
  const parts = hms.split(':').map(Number);
  while (parts.length < 3) parts.unshift(0);
  return parts[0] * 3600 + parts[1] * 60 + parts[2] + Number(`0.${frac}`);
}

export function parseTranscriptText(raw) {
  const text = raw.replace(/\r/g, '').trim();
  const cues = [];
  const arrow = new RegExp(`(${TS.source})\\s*-->\\s*(${TS.source})`);
  if (arrow.test(text)) {
    for (const block of text.split(/\n\s*\n/)) {
      const lines = block.split('\n');
      const ti = lines.findIndex((l) => arrow.test(l));
      if (ti === -1) continue;
      const m = lines[ti].match(arrow);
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
      const m = l.match(lead);
      cues.push({ start: toSec(m[1]), end: 0, text: m[3] });
    }
    for (let i = 0; i < cues.length; i++) cues[i].end = cues[i + 1]?.start ?? cues[i].start + 4;
    return cues.filter((c) => c.text);
  }
  // 純文字沒有時間，每行假設 4 秒
  return lines.map((l, i) => ({ start: i * 4, end: i * 4 + 4, text: l }));
}

// YouTube 下載的 VTT 自動字幕常有重複的滾動行
function dedupeRolling(cues) {
  const out = [];
  for (const c of cues) {
    const prev = out[out.length - 1];
    if (prev && c.text.startsWith(prev.text)) {
      const rest = c.text.slice(prev.text.length).trim();
      if (rest) out.push({ ...c, text: rest });
    } else if (!prev || prev.text !== c.text) out.push(c);
  }
  return out;
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

// 影片目前時間 t 對應的字幕索引：最後一個 start <= t 的段落；t 在第一段之前回傳 -1
export function findCueIndex(cues, t) {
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

// 套用人名校正：只改 text，保留時間；被改過的段落留下 orig
export function applyCorrections(cues, corrections) {
  if (!corrections?.length) return cues;
  return cues.map((c) => {
    let t = c.text;
    for (const { from, to } of corrections) t = t.split(from).join(to);
    return t === c.text ? c : { ...c, text: t, orig: c.orig ?? c.text };
  });
}
