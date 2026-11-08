// 探索頁（全螢幕的畫布）用的純函式：逐字稿排成段落、回應鏈的清單、連線的說明、畫布的移動和縮放。
// 不碰畫面和瀏覽器，方便測試
import { judgmentKey, kindAt, type Chain, type Section, type SectionKind } from './exchanges.ts';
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

export interface ChainRow {
  id: string;
  start: number;
  speaker: string;
  preview: string;
  size: number;
  /** 第一個單位是被判斷過的問題時，每位候選人的回答判斷 */
  verdicts: { cand: string; answered: string }[];
}

export function chainRows(chains: Chain[], byId: ReadonlyMap<string, Sentence>, judgmentKeys: readonly string[], judgmentOf: (key: string) => JudgmentValue | null): ChainRow[] {
  return chains.flatMap((c) => {
    const first = byId.get(c.id);
    if (!first) return [];
    const verdicts = judgmentKeys
      .filter((k) => k.startsWith(`${c.id}:`))
      .flatMap((k) => {
        const j = judgmentOf(k);
        return j ? [{ cand: k.slice(c.id.length + 1), answered: j.answered }] : [];
      });
    return [{ id: c.id, start: first.start, speaker: first.speaker, preview: preview(first.text), size: c.ids.length, verdicts }];
  });
}

// ---- 連線的說明 ----

export interface EdgeDetail {
  child: string;
  parent: string;
  /** 使用者改過這個單位回應誰 */
  edited: boolean;
  /** 這是回應攻擊的防禦（質疑與回應的配對） */
  defends: boolean;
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
    links,
    edited,
  }: {
    judgmentOf: (key: string) => JudgmentValue | null;
    followUpOf: (id: string) => string | null;
    links: ReadonlyMap<string, string>;
    edited: (id: string) => boolean;
  }
): EdgeDetail {
  const j = judgmentOf(judgmentKey(parent.id, child.speaker));
  const fu = followUpOf(child.id);
  return {
    child: child.id,
    parent: parent.id,
    edited: edited(child.id),
    defends: links.get(child.id) === parent.id,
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

/** 文章欄放在左邊面板和右邊小地圖中間的空白：縮放到欄的寬度剛好放進空白（左右各留 pad），這一行的高度在視窗正中間 */
export function centerColumn(col: { x: number; w: number }, y: number, space: { left: number; right: number; h: number }, limits: Limits, pad = 24): View {
  const k = clamp((space.right - space.left - 2 * pad) / Math.max(1, col.w), limits.min, limits.max);
  return { k, x: (space.left + space.right) / 2 - (col.x + col.w / 2) * k, y: space.h / 2 - y * k };
}

/** 浮動卡片的一項：顯示的值（使用者改過就是使用者的）、模型的答案和信心、有沒有改過 */
export interface CardField {
  value: string;
  model: string;
  conf: number;
  changed: boolean;
}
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
    fn: { value: fn ?? l.function, model: l.function, conf: l.functionConfidence, changed: fn !== undefined && fn !== l.function },
    topic: { value: topic ?? l.topic, model: l.topic, conf: l.topicConfidence, changed: topic !== undefined && topic !== l.topic },
  };
}
