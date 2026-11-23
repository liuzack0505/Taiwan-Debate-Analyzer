// 探索頁（全螢幕的畫布）用的純函式：逐字稿排成段落、回應鏈的清單、連線的說明、畫布的移動和縮放。
// 不碰畫面和瀏覽器，方便測試
import { judgmentKey, kindAt, type Chain, type ExchangeView, type GraphEdge, type Section, type SectionKind } from './exchanges.ts';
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

type Roles = Pick<ExchangeView, 'replyKind' | 'questionFor' | 'repliesTo'>;

export interface TreeRow {
  id: string;
  parent: string | null;
  /** 第幾層：最上層是 0 */
  depth: number;
  /** 反應的種類（接受、質疑、再問一次）；不是反應或沒有判斷就沒有 */
  reaction?: string;
  /** 放在這一列的回答判斷：某位候選人對一個問題的判斷，放在他在這個討論點裡回應那個問題的第一個單位；沒有就放在問題那一列 */
  verdicts: ChainVerdict[];
}

/** 一條鏈排成樹：回應和反應接在鏈給的上層下面（同一層依時間），沒有上層的在最上層；標出回答判斷 */
export function chainTree(
  chain: Chain,
  byId: ReadonlyMap<string, Sentence>,
  {
    roles,
    judgmentKeys,
    judgmentOf,
    reactionOf = () => null,
  }: {
    roles: Roles;
    judgmentKeys: readonly string[];
    judgmentOf: (key: string) => JudgmentValue | null;
    reactionOf?: (id: string) => string | null;
  },
): TreeRow[] {
  const kids = new Map<string, string[]>();
  for (const id of chain.ids) {
    const p = chain.parent[id];
    if (p) kids.set(p, [...(kids.get(p) ?? []), id]);
  }
  const byQ = keysByQuestion(judgmentKeys);
  const placed = new Map<string, ChainVerdict[]>();
  const add = (id: string, v: ChainVerdict) => placed.set(id, [...(placed.get(id) ?? []), v]);
  for (const id of chain.ids) {
    for (const v of verdictsOf(id, byQ, judgmentOf)) {
      const below = new Set(roles.repliesTo(id));
      const answer = chain.ids.find((k) => byId.get(k)?.speaker === v.cand && roles.replyKind(k) === 'response' && below.has(k));
      add(answer ?? id, v);
    }
  }
  const out: TreeRow[] = [];
  const walk = (id: string, depth: number, seen: Set<string>) => {
    if (seen.has(id)) return;
    seen.add(id);
    const reaction = reactionOf(id);
    out.push({ id, parent: chain.parent[id] ?? null, depth, ...(reaction ? { reaction } : {}), verdicts: placed.get(id) ?? [] });
    for (const k of kids.get(id) ?? []) walk(k, depth + 1, seen);
  };
  const seen = new Set<string>();
  for (const id of chain.ids) if (!chain.parent[id]) walk(id, 0, seen);
  return out;
}

// ---- 連線的說明 ----

export interface EdgeDetail {
  child: string;
  parent: string;
  /** 下層是回應、而且它的交鋒是一個問題、有對下層講者的判斷：有沒有回答 */
  answered?: string;
  nonReply?: string | null;
  /** 下層是反應：種類 */
  reaction?: string;
}

export function edgeDetail(
  child: Sentence,
  parent: Sentence,
  {
    roles,
    judgmentOf,
    reactionOf,
  }: {
    roles: Roles;
    judgmentOf: (key: string) => JudgmentValue | null;
    reactionOf: (id: string) => string | null;
  },
): EdgeDetail {
  const kind = roles.replyKind(child.id);
  // 下層在回答的問題：上層自己，或上層上面最近的一個別人問的問題
  const question = kind === 'response' ? roles.questionFor(child.id, parent.id) : undefined;
  const j = question ? judgmentOf(judgmentKey(question, child.speaker)) : null;
  const reaction = kind === 'reaction' ? reactionOf(child.id) : null;
  return {
    child: child.id,
    parent: parent.id,
    ...(j ? { answered: j.answered, nonReply: j.nonReply } : {}),
    ...(reaction ? { reaction } : {}),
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

// ---- 討論線的圖 ----

export interface GraphBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface GraphLayout {
  boxes: Map<string, GraphBox>;
  size: Size;
  /** 每個方塊那一層的下緣（線從這裡才開始彎，不會壓到同一層比較高的方塊） */
  floor: Map<string, number>;
  /** 跨過好幾層的線（`from>to`）在中間每一層經過的位置：w 是 0，y 到 y + h 是那一層 */
  routes: Map<string, GraphBox[]>;
}
type LayoutChain = Pick<Chain, 'ids' | 'edges' | 'layer'>;
interface LayoutOpts {
  w?: number;
  gapX?: number;
  gapY?: number;
  minH?: number;
}

/**
 * 討論線排成一層一層的圖：一個單位在它上面的單位的下一層，同一層依時間由左到右，再盡量放在上面、下面相連的單位的正中間。
 * heights 是量好的每個方塊的高度（還沒量到的用 minH）；每一層的高度是那一層最高的方塊。
 * 沒有線連在一起的幾群各排各的，依時間由上到下放（不然一群裡很高的方塊會把另一群的線拉得很長）。
 * 跨過好幾層的線在中間每一層有自己的位置，不會從別的方塊後面穿過去
 */
export function layoutGraph(chain: LayoutChain, heights: ReadonlyMap<string, number>, opts: LayoutOpts = {}): GraphLayout {
  const root = new Map(chain.ids.map((id) => [id, id]));
  const find = (id: string): string => (root.get(id) === id ? id : (root.set(id, find(root.get(id)!)), root.get(id)!));
  for (const e of chain.edges) if (root.has(e.from) && root.has(e.to)) root.set(find(e.from), find(e.to));
  const groups = [...Map.groupBy(chain.ids, find).values()];
  if (groups.length < 2) return layoutGroup(chain, heights, opts);
  const out: GraphLayout = { boxes: new Map(), size: { w: 0, h: 0 }, floor: new Map(), routes: new Map() };
  const gap = opts.gapY ?? 64;
  let y = 0;
  for (const ids of groups) {
    const inside = new Set(ids);
    const min = Math.min(...ids.map((id) => chain.layer[id] ?? 0));
    const g = layoutGroup({ ids, edges: chain.edges.filter((e) => inside.has(e.from)), layer: Object.fromEntries(ids.map((id) => [id, (chain.layer[id] ?? 0) - min])) }, heights, opts);
    for (const [id, b] of g.boxes) out.boxes.set(id, { ...b, y: b.y + y });
    for (const [id, f] of g.floor) out.floor.set(id, f + y);
    for (const [k, r] of g.routes) out.routes.set(k, r.map((b) => ({ ...b, y: b.y + y })));
    out.size.w = Math.max(out.size.w, g.size.w);
    y += g.size.h + gap;
  }
  out.size.h = y - gap;
  return out;
}

function layoutGroup(chain: LayoutChain, heights: ReadonlyMap<string, number>, { w = 340, gapX = 28, gapY = 64, minH = 80 }: LayoutOpts): GraphLayout {
  const PASS_W = 20; // 一條經過的線佔的寬度
  const at = new Map(chain.ids.map((id, i) => [id, i]));
  const layerOf = new Map(chain.ids.map((id) => [id, chain.layer[id] ?? 0]));
  const layers: string[][] = [];
  for (const id of chain.ids) (layers[layerOf.get(id)!] ??= []).push(id);
  for (let l = 0; l < layers.length; l++) layers[l] ??= [];
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  const link = (from: string, to: string) => {
    up.set(to, [...(up.get(to) ?? []), from]);
    down.set(from, [...(down.get(from) ?? []), to]);
  };
  // 跨過好幾層的線：中間每一層放一個「經過的位置」，跟方塊一起排
  const passes = new Map<string, string[]>();
  for (const e of chain.edges) {
    const a = layerOf.get(e.from);
    const b = layerOf.get(e.to);
    if (a === undefined || b === undefined) continue;
    const key = `${e.from}>${e.to}`;
    let prev = e.from;
    for (let l = a + 1; l < b; l++) {
      const id = `${key}@${l}`;
      layers[l].push(id);
      at.set(id, at.get(e.to)! + 0.5);
      passes.set(key, [...(passes.get(key) ?? []), id]);
      link(prev, id);
      prev = id;
    }
    link(prev, e.to);
  }
  const wOf = (id: string) => (layerOf.has(id) ? w : PASS_W);
  const x = new Map<string, number>(); // 中心
  // 一層：依想要的位置排（一樣就依時間），由左到右放，不重疊；再整層往左移回想要的位置附近
  const place = (ids: string[], want: (id: string) => number | null) => {
    let next = 0;
    const list = ids
      .map((id) => {
        const def = next + wOf(id) / 2;
        next += wOf(id) + gapX;
        return { id, want: want(id) ?? x.get(id) ?? def };
      })
      .sort((a, b) => a.want - b.want || at.get(a.id)! - at.get(b.id)!);
    let right = -Infinity;
    for (const n of list) {
      const c = Math.max(n.want, right + gapX + wOf(n.id) / 2);
      x.set(n.id, c);
      right = c + wOf(n.id) / 2;
    }
    const shift = list.reduce((s, n) => s + (x.get(n.id)! - n.want), 0) / Math.max(1, list.length);
    for (const n of list) x.set(n.id, x.get(n.id)! - shift);
  };
  const mean = (ids: string[] | undefined) => {
    const xs = (ids ?? []).flatMap((id) => (x.has(id) ? [x.get(id)!] : []));
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  for (const l of layers) place(l, (id) => mean(up.get(id)));
  for (let pass = 0; pass < 2; pass++) {
    for (let l = layers.length - 2; l >= 0; l--) place(layers[l], (id) => mean(down.get(id)) ?? mean(up.get(id)));
    for (let l = 1; l < layers.length; l++) place(layers[l], (id) => mean(up.get(id)) ?? mean(down.get(id)));
  }
  const left = Math.min(...[...x].map(([id, c]) => c - wOf(id) / 2), Infinity);
  const boxes = new Map<string, GraphBox>();
  const floor = new Map<string, number>();
  const passBox = new Map<string, GraphBox>();
  let y = 0;
  for (const l of layers) {
    const h = Math.max(minH, ...l.filter((id) => layerOf.has(id)).map((id) => heights.get(id) ?? minH));
    for (const id of l) {
      if (layerOf.has(id)) {
        boxes.set(id, { x: x.get(id)! - w / 2 - left, y, w, h: heights.get(id) ?? minH });
        floor.set(id, y + h);
      } else passBox.set(id, { x: x.get(id)! - left, y, w: 0, h });
    }
    y += h + gapY;
  }
  const routes = new Map([...passes].map(([k, ids]) => [k, ids.map((id) => passBox.get(id)!)]));
  const all = [...boxes.values(), ...passBox.values()];
  return { boxes, size: { w: Math.max(w, ...all.map((b) => b.x + b.w + (b.w ? 0 : PASS_W / 2))), h: Math.max(0, y - gapY) }, floor, routes };
}

/**
 * 圖上一條線的路徑：從上面方塊的下緣中間到下面方塊的上緣中間。
 * floor：上面方塊那一層的下緣（線先直直往下到那裡才彎）；mids：線在中間每一層經過的位置（直直穿過那一層）
 */
export function graphPath(a: GraphBox, b: GraphBox, tagUp = 32, { floor, mids = [] }: { floor?: number; mids?: readonly GraphBox[] } = {}): { d: string; mid: { x: number; y: number } } {
  const x2 = b.x + b.w / 2;
  const y2 = b.y;
  let x1 = a.x + a.w / 2;
  let y1 = a.y + a.h;
  let d = `M ${x1} ${y1}`;
  if (floor !== undefined && floor > y1) d += ` L ${x1} ${(y1 = floor)}`;
  for (const m of mids) {
    const c = Math.max(24, (m.y - y1) / 2);
    d += ` C ${x1} ${y1 + c}, ${m.x} ${m.y - c}, ${m.x} ${m.y} L ${m.x} ${m.y + m.h}`;
    x1 = m.x;
    y1 = m.y + m.h;
  }
  const c = Math.max(24, (y2 - y1) / 2);
  // 標記的位置：線上、下面方塊上方 tagUp 的地方（線跨過好幾層時，中點會壓在別的方塊上）
  const want = Math.max((y1 + y2) / 2, y2 - tagUp);
  const at = (t: number, p0: number, p1: number, p2: number, p3: number) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const t = (lo + hi) / 2;
    if (at(t, y1, y1 + c, y2 - c, y2) < want) lo = t;
    else hi = t;
  }
  return { d: `${d} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`, mid: { x: at(lo, x1, x1, x2, x2), y: want } };
}

/** 文字依標出來的範圍切成幾段（範圍可以重疊、不用排好）：on 是標出來的 */
export function markSpans(text: string, spans: readonly (readonly [number, number])[]): { text: string; on: boolean }[] {
  const sorted = spans.map(([a, b]) => [Math.max(0, a), Math.min(text.length, b)] as [number, number]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  const merged: [number, number][] = [];
  for (const s of sorted) {
    const last = merged.at(-1);
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  const out: { text: string; on: boolean }[] = [];
  let cur = 0;
  for (const [a, b] of merged) {
    if (a > cur) out.push({ text: text.slice(cur, a), on: false });
    out.push({ text: text.slice(a, b), on: true });
    cur = b;
  }
  if (cur < text.length || !out.length) out.push({ text: text.slice(cur), on: false });
  return out;
}

/** 圖上的一疊：同一輪發言裡，回應同一些單位的單位（依時間由上到下）。id 是第一個單位的編號 */
export interface GraphStack {
  id: string;
  ids: string[];
}
/** 兩疊之間的一條線：links 是它代表的單位之間的線 */
export interface StackEdge {
  from: string;
  to: string;
  kind: 'reply' | 'setup';
  via: boolean;
  links: GraphEdge[];
}
export interface StackGraph {
  stacks: GraphStack[];
  stackOf: Map<string, string>;
  edges: StackEdge[];
  layer: Record<string, number>;
}

// 辯論是一輪一輪說的：一輪裡回應同一疊話的單位疊成一疊（一個回答切成的幾段、連著問的幾個問題、鋪陳和它的問題），
// 圖上一輪對一輪只有一條線，不是每個單位一條。turnOf：單位在整場的第幾輪
export function stackGraph(chain: Pick<Chain, 'ids' | 'edges'>, turnOf: (id: string) => number): StackGraph {
  const inside = new Set(chain.ids);
  const edges = chain.edges.filter((e) => inside.has(e.from) && inside.has(e.to));
  const ups = new Map<string, string[]>();
  for (const e of edges) if (e.kind === 'reply') ups.set(e.to, [...(ups.get(e.to) ?? []), e.from]);
  const byKey = new Map<string, GraphStack>();
  const stackOf = new Map<string, string>();
  for (const id of chain.ids) {
    // 回應的是同一疊（同一輪）裡不同的單位也算同一些話：一段發言回答對方一段發言裡的三個問題，是一疊由上到下，不是三疊並排
    const key = `${turnOf(id)}|${[...new Set((ups.get(id) ?? []).map((x) => stackOf.get(x) ?? x))].sort().join(',')}`;
    let s = byKey.get(key);
    if (!s) byKey.set(key, (s = { id, ids: [] }));
    s.ids.push(id);
    stackOf.set(id, s.id);
  }
  const stacks = [...byKey.values()];
  const joined = new Map<string, StackEdge>();
  for (const e of edges) {
    const from = stackOf.get(e.from)!;
    const to = stackOf.get(e.to)!;
    if (from === to) continue;
    const k = `${from}>${to}`;
    const had = joined.get(k);
    if (had) {
      had.links.push(e);
      if (e.kind === 'reply') had.kind = 'reply';
      had.via &&= !!e.via;
    } else joined.set(k, { from, to, kind: e.kind, via: !!e.via, links: [e] });
  }
  const out = [...joined.values()];
  const above = new Map<string, string[]>();
  for (const e of out) above.set(e.to, [...(above.get(e.to) ?? []), e.from]);
  const layer: Record<string, number> = {};
  const depth = (u: string, path: Set<string>): number => {
    if (layer[u] !== undefined) return layer[u];
    if (path.has(u)) return 0;
    path.add(u);
    const d = Math.max(-1, ...(above.get(u) ?? []).map((x) => depth(x, path))) + 1;
    path.delete(u);
    return (layer[u] = d);
  };
  for (const s of stacks) depth(s.id, new Set());
  // 最上面的一疊（鋪陳、晚才被回應的話）放在它下面最近的一疊的上一層，不然會離它接的話很遠
  const below = new Map<string, string[]>();
  for (const e of out) below.set(e.from, [...(below.get(e.from) ?? []), e.to]);
  for (const s of [...stacks].reverse()) if (!above.has(s.id) && below.has(s.id)) layer[s.id] = Math.max(0, Math.min(...below.get(s.id)!.map((x) => layer[x])) - 1);
  return { stacks, stackOf, edges: out, layer };
}
