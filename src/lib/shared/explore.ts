// 探索頁（全螢幕的畫布）用的純函式：逐字稿排成段落、回應鏈的清單、連線的說明、畫布的移動和縮放。
// 不碰畫面和瀏覽器，方便測試
import { judgmentKey, kindAt, type Chain, type LinkKind, type Section, type SectionKind } from './exchanges.ts';
import type { JudgmentValue } from './label-edits.ts';
import type { Label, Sentence } from './types.ts';

// ---- 段落 ----

export interface Paragraph {
  /** 段落的編號：第一個單位的編號 */
  id: string;
  speaker: string;
  start: number;
  units: Sentence[];
  /** 這一段是某個段落（申論、提問、交叉詰問）的開頭時，標題用的段落種類 */
  heading?: SectionKind;
}

/** 依時間把單位排成段落：同一位講者連續說的單位是一段；換段落種類的地方另起一段並加標題（沒有段落資料就不加標題） */
export function paragraphs(units: Sentence[], sections: Section[] | null | undefined): Paragraph[] {
  const out: Paragraph[] = [];
  let lastKind: SectionKind | null = null;
  for (const u of units) {
    const kind = sections?.length ? kindAt(sections, u.cue) : null;
    const newSection = kind !== null && kind !== lastKind;
    const prev = out[out.length - 1];
    if (prev && prev.speaker === u.speaker && !newSection) prev.units.push(u);
    else out.push({ id: u.id, speaker: u.speaker, start: u.start, units: [u], ...(newSection ? { heading: kind! } : {}) });
    if (kind !== null) lastKind = kind;
  }
  return out;
}

// ---- 回應鏈的清單 ----

/** 文字的前幾個字（太長加「…」） */
export const preview = (text: string, n = 20): string => {
  const t = text.replace(/\s+/g, ' ').trim();
  return [...t].length > n ? `${[...t].slice(0, n).join('')}…` : t;
};

export interface ChainVerdict {
  /** 判斷的鍵「問題:候選人」 */
  key: string;
  question: string;
  cand: string;
  answered: string;
}

export interface ChainRow {
  id: string;
  /** 討論點的標題 */
  title: string;
  start: number;
  speaker: string;
  preview: string;
  size: number;
  /** 鏈裡每一個被判斷過的問題、每位候選人的回答判斷（使用者改過的優先），依時間 */
  verdicts: ChainVerdict[];
}

/** 判斷的鍵依問題分組（鍵是「問題:候選人」） */
function keysByQuestion(judgmentKeys: readonly string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const k of judgmentKeys) {
    const at = k.indexOf(':');
    if (at < 0) continue;
    const q = k.slice(0, at);
    out.set(q, [...(out.get(q) ?? []), k]);
  }
  return out;
}

function verdictsOf(id: string, byQ: Map<string, string[]>, judgmentOf: (key: string) => JudgmentValue | null): ChainVerdict[] {
  return (byQ.get(id) ?? []).flatMap((key) => {
    const j = judgmentOf(key);
    return j ? [{ key, question: id, cand: key.slice(id.length + 1), answered: j.answered }] : [];
  });
}

export function chainRows(chains: readonly (Chain & { title?: string })[], byId: ReadonlyMap<string, Sentence>, judgmentKeys: readonly string[], judgmentOf: (key: string) => JudgmentValue | null): ChainRow[] {
  const byQ = keysByQuestion(judgmentKeys);
  return chains.flatMap((c) => {
    const first = byId.get(c.ids[0] ?? '');
    if (!first) return [];
    const verdicts = c.ids.flatMap((id) => verdictsOf(id, byQ, judgmentOf));
    return [{ id: c.id, title: c.title ?? preview(first.text), start: first.start, speaker: first.speaker, preview: preview(first.text), size: c.ids.length, verdicts }];
  });
}

/** 鏈裡一個單位的角色：最上層的單位是「問」（問題）或「發言」；其他的是它連到上層的種類 */
export type ChainRole = 'question' | 'start' | LinkKind;

export interface TreeRow {
  id: string;
  parent: string | null;
  /** 第幾層：最上層是 0 */
  depth: number;
  role: ChainRole;
  /** 使用者改過這個單位回應誰 */
  edited: boolean;
  /** 放在這一列的回答判斷：回答那一位候選人對上層問題的判斷放在他第一個回答的單位；沒有回答單位的候選人放在問題那一列 */
  verdicts: ChainVerdict[];
}

/** 一條鏈排成樹：每個單位接在它回應的單位下面（同一層依時間），上層不在鏈裡的單位在最上層；標出角色和回答判斷 */
export function chainTree(
  chain: Chain,
  byId: ReadonlyMap<string, Sentence>,
  {
    isQuestion,
    linkKind,
    edited,
    judgmentKeys,
    judgmentOf,
  }: {
    isQuestion: (id: string) => boolean;
    linkKind: (child: string, parent: string) => LinkKind;
    edited: (id: string) => boolean;
    judgmentKeys: readonly string[];
    judgmentOf: (key: string) => JudgmentValue | null;
  },
): TreeRow[] {
  const kids = new Map<string, string[]>();
  for (const id of chain.ids) {
    const p = chain.parent[id];
    if (p) kids.set(p, [...(kids.get(p) ?? []), id]);
  }
  const byQ = keysByQuestion(judgmentKeys);
  // 每個問題的判斷：放到那位候選人第一個回答它的單位（直接的下一層）；沒有就放在問題自己
  const placed = new Map<string, ChainVerdict[]>();
  const add = (id: string, v: ChainVerdict) => placed.set(id, [...(placed.get(id) ?? []), v]);
  for (const id of chain.ids) {
    for (const v of verdictsOf(id, byQ, judgmentOf)) {
      const answer = (kids.get(id) ?? []).find((k) => byId.get(k)?.speaker === v.cand);
      add(answer ?? id, v);
    }
  }
  const out: TreeRow[] = [];
  const walk = (id: string, depth: number, seen: Set<string>) => {
    if (seen.has(id)) return;
    seen.add(id);
    const parent = chain.parent[id] ?? null;
    const role: ChainRole = parent ? linkKind(id, parent) : isQuestion(id) ? 'question' : 'start';
    out.push({ id, parent, depth, role, edited: edited(id), verdicts: placed.get(id) ?? [] });
    for (const k of kids.get(id) ?? []) walk(k, depth + 1, seen);
  };
  const seen = new Set<string>();
  for (const id of chain.ids) if (!chain.parent[id]) walk(id, 0, seen);
  return out;
}

/** 使用者移出這個討論點的單位：模型放在這裡、現在不在。依時間 */
export function movedOutOf(model: readonly string[], now: readonly string[], units: readonly Sentence[]): Sentence[] {
  const was = new Set(model);
  const is = new Set(now);
  return units.filter((u) => was.has(u.id) && !is.has(u.id));
}

// ---- 連線的說明 ----

export interface EdgeDetail {
  child: string;
  parent: string;
  /** 使用者改過這個單位回應誰 */
  edited: boolean;
  /** 連結的種類：回答、追問、反駁（規則算的，跟著使用者的修正） */
  kind: LinkKind;
  /** 上層是問題、而且有對下層講者的判斷：有沒有回答 */
  answered?: string;
  nonReply?: string | null;
  /** 下層是提問的人聽完回答之後的反應 */
  followUp?: string;
}

export function edgeDetail(
  child: Sentence,
  parent: Sentence,
  {
    judgmentOf,
    followUpOf,
    linkKind,
    edited,
  }: {
    judgmentOf: (key: string) => JudgmentValue | null;
    followUpOf: (id: string) => string | null;
    linkKind: (child: string, parent: string) => LinkKind;
    edited: (id: string) => boolean;
  }
): EdgeDetail {
  const j = judgmentOf(judgmentKey(parent.id, child.speaker));
  const fu = followUpOf(child.id);
  return {
    child: child.id,
    parent: parent.id,
    edited: edited(child.id),
    kind: linkKind(child.id, parent.id),
    ...(j ? { answered: j.answered, nonReply: j.nonReply } : {}),
    ...(fu ? { followUp: fu } : {}),
  };
}

// ---- 畫布的移動和縮放 ----

/** 畫面上的位置 = 畫布上的位置 × k + (x, y) */
export interface View {
  x: number;
  y: number;
  k: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Limits {
  min: number;
  max: number;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 整個內容放進視窗（四邊留 pad），縮放不超過 max */
export function fitView(bounds: Rect, vp: Size, { pad = 40, max = 1 }: { pad?: number; max?: number } = {}): View {
  const k = Math.min(max, (vp.w - 2 * pad) / Math.max(1, bounds.w), (vp.h - 2 * pad) / Math.max(1, bounds.h));
  return { k, x: (vp.w - bounds.w * k) / 2 - bounds.x * k, y: (vp.h - bounds.h * k) / 2 - bounds.y * k };
}

/** 以畫面上的一點為中心縮放：那一點下面的內容不動 */
export function zoomAt(view: View, p: { x: number; y: number }, factor: number, limits: Limits): View {
  const k = clamp(view.k * factor, limits.min, limits.max);
  const wx = (p.x - view.x) / view.k;
  const wy = (p.y - view.y) / view.k;
  return { k, x: p.x - wx * k, y: p.y - wy * k };
}

/** 把一塊內容移到視窗中間；縮放至少 minK（看得清楚字），不超過 limits.max */
export function centerOn(view: View, r: Rect, vp: Size, { minK = 0.9, max = 2.5 }: { minK?: number; max?: number } = {}): View {
  const k = clamp(Math.max(view.k, minK), 0, max);
  return { k, x: vp.w / 2 - (r.x + r.w / 2) * k, y: vp.h / 2 - (r.y + r.h / 2) * k };
}

/** 兩個視角之間的中間（t 從 0 到 1），動畫用；緩出 */
export function between(a: View, b: View, t: number): View {
  const e = 1 - (1 - t) ** 3;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e };
}

/** 影片時間 t 時正在播的單位：開始時間 ≤ t 的最後一個（兩個單位中間算前一個）；在第一個之前是 null。units 依時間排好 */
export function unitAt<T extends { start: number }>(units: readonly T[], t: number): T | null {
  let lo = 0;
  let hi = units.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (units[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? null : units[found];
}

// ---- 畫面的空間：手機、看得清楚的縮放、文章欄、選了的鏈、浮動卡片的位置 ----

/** 視窗比這個窄就是手機的版面：面板變成底部的抽屜、沒有小地圖、文章欄變窄 */
export const PHONE_MAX = 700;
export const isPhone = (w: number) => w < PHONE_MAX;
/** 看得清楚字的最小縮放（文章的字 19 px × 0.65 ≈ 12 px）：移到單位或鏈不會縮得比這個小 */
export const READABLE_K = 0.65;

/** 畫布上沒有被面板、小地圖或抽屜蓋住的地方（畫布的座標） */
export interface Space {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 文章欄的縮放：欄寬剛好放進空白（左右各留 pad），不小於 minK，在 limits 裡 */
function columnZoom(colW: number, space: Space, limits: Limits, pad: number, minK: number): number {
  return clamp(Math.max(minK, (space.right - space.left - 2 * pad) / Math.max(1, colW)), limits.min, limits.max);
}

/** 縮放 k 時文章欄的 x：放得下（兩邊留 pad）就置中；放不下（字要看得清楚）就靠左，左邊留給回應的連線 */
function columnX(col: { x: number; w: number }, space: Space, k: number, pad: number): number {
  const free = space.right - space.left;
  const w = col.w * k;
  const left = w + 2 * pad <= free ? space.left + (free - w) / 2 : space.left + clamp(free - w, 8, pad);
  return left - col.x * k;
}

/** 文章欄放在左邊面板和右邊小地圖中間的空白：縮放到欄的寬度剛好放進空白（左右各留 pad，但不小於 minK），這一行的高度在空白的正中間 */
export function centerColumn(col: { x: number; w: number }, y: number, space: Space, limits: Limits, { pad = 24, minK = 0 }: { pad?: number; minK?: number } = {}): View {
  const k = columnZoom(col.w, space, limits, pad, minK);
  return { k, x: columnX(col, space, k, pad), y: (space.top + space.bottom) / 2 - y * k };
}

/** 一打開的視角：文章欄放進空白（不蓋到面板和小地圖），不放大超過 100%，從最上面開始 */
export function firstView(col: { x: number; w: number }, space: Space, { pad = 24, top = 24 }: { pad?: number; top?: number } = {}): View {
  const k = Math.min(1, Math.max(0.05, (space.right - space.left - 2 * pad) / Math.max(1, col.w)));
  return { k, x: columnX(col, space, k, pad), y: space.top + top };
}

/** 幾個方塊合起來的範圍；沒有就是 null */
export function boundsOf(rects: readonly Rect[]): Rect | null {
  if (!rects.length) return null;
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  return { x, y, w: right - x, h: bottom - y };
}

/**
 * 選了一條鏈時的視角。文章欄的縮放和移到單位一樣（欄放進空白、不小於 minK）。
 * 整條鏈放得下就把鏈放在空白的正中間；放不下就縮小到整條鏈放進來（像「全部顯示」），但不小於 minK；
 * 還是放不下就用 minK，選了的單位（focus）放在中間，盡量多看到鏈（不移到鏈的範圍外面）
 */
export function chainView(
  chain: Rect,
  focus: Rect,
  col: { x: number; w: number },
  space: Space,
  limits: Limits,
  { pad = 72, minK = READABLE_K, vpad = 32 }: { pad?: number; minK?: number; vpad?: number } = {},
): View {
  const avail = Math.max(1, space.bottom - space.top - 2 * vpad);
  let k = columnZoom(col.w, space, limits, pad, minK);
  if (chain.h * k > avail) k = clamp(Math.max(minK, avail / Math.max(1, chain.h)), limits.min, limits.max);
  const visible = (space.bottom - space.top) / k; // 看得到的高度（畫布的座標）
  let top: number;
  if (chain.h * k <= avail + 1e-6) top = chain.y + chain.h / 2 - visible / 2;
  else {
    const m = vpad / k;
    top = clamp(focus.y + focus.h / 2 - visible / 2, chain.y - m, chain.y + chain.h + m - visible);
  }
  return { k, x: columnX(col, space, k, pad), y: space.top - top * k };
}

/** 回應的連線：從 y1 到 y2，在文章欄左邊（x0）往左彎出去，越長彎越多但不超過 maxBend。mid 是放說明的點 */
export function edgePath(x0: number, y1: number, y2: number, maxBend = 178): { d: string; mid: { x: number; y: number } } {
  const bend = Math.min(maxBend, 28 + Math.min(150, Math.abs(y1 - y2) * 0.12));
  return { d: `M ${x0} ${y1} C ${x0 - bend} ${y1}, ${x0 - bend} ${y2}, ${x0} ${y2}`, mid: { x: x0 - bend * 0.75, y: (y1 + y2) / 2 } };
}

/**
 * 浮動卡片放在哪裡（畫面座標）：先試指標的右下，再試右上、左下、左上。挑不會蓋到 avoid（例如選了的單位）、
 * 不用移就在視窗裡的位置；都不行就挑蓋到最少、移動最少的，再推回視窗裡（四邊留 margin）
 */
export function placeCard(
  at: { x: number; y: number },
  size: Size,
  vp: Size,
  { gap = 18, margin = 8, avoid = [] }: { gap?: number; margin?: number; avoid?: readonly Rect[] } = {},
): { left: number; top: number } {
  const tries = [
    { left: at.x + gap, top: at.y + gap },
    { left: at.x + gap, top: at.y - gap - size.h },
    { left: at.x - gap - size.w, top: at.y + gap },
    { left: at.x - gap - size.w, top: at.y - gap - size.h },
  ];
  const into = (v: number, len: number, max: number) => (len + 2 * margin >= max ? margin : clamp(v, margin, max - len - margin));
  const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  let best: { left: number; top: number } = { left: margin, top: margin };
  let bestScore = Infinity;
  for (const t of tries) {
    const p = { left: into(t.left, size.w, vp.w), top: into(t.top, size.h, vp.h) };
    const box = { x: p.left, y: p.top, w: size.w, h: size.h };
    const covered = avoid.reduce((n, r) => n + overlap(box, r), 0);
    const score = covered * 1000 + Math.abs(p.left - t.left) + Math.abs(p.top - t.top);
    if (score < bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

/** 浮動卡片的一項：顯示的值（使用者改過就是使用者的）、模型的答案和信心、有沒有改過 */
export interface CardField {
  value: string;
  model: string;
  /** 模型的信心；公開網站的資料沒有 */
  conf?: number;
  changed: boolean;
  /** 複查模型重選後和 Jev 不一樣時，Jev 原本的答案（信心 conf 是 Jev 的）；公開網站的資料沒有 */
  jev?: string;
}
/** 複查模型把這個欄位改成和 Jev 不一樣的答案：Jev 原本的答案 */
const jevOf = (l: Label, f: 'function' | 'topic'): { jev?: string } => (l.recheck?.[f] !== undefined && l.recheck[f] !== l[f] ? { jev: l.recheck[f] } : {});
/** 滑鼠停在單位上的卡片內容：只有 Jev 分類那一次的類別和主題；沒有分類（主持人、其他人）就是 null */
export function unitCard(
  id: string,
  { labels, overrides, edits }: { labels: ReadonlyMap<string, Label>; overrides: ReadonlyMap<string, string>; edits: ReadonlyMap<string, { topic?: string }> },
): { fn: CardField; topic: CardField } | null {
  const l = labels.get(id);
  if (!l) return null;
  const fn = overrides.get(id);
  const topic = edits.get(id)?.topic;
  return {
    fn: { value: fn ?? l.function, model: l.function, conf: l.functionConfidence, changed: fn !== undefined && fn !== l.function, ...jevOf(l, 'function') },
    topic: { value: topic ?? l.topic, model: l.topic, conf: l.topicConfidence, changed: topic !== undefined && topic !== l.topic, ...jevOf(l, 'topic') },
  };
}
