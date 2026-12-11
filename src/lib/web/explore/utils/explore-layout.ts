// 探索頁（全螢幕的畫布）用的純函式：逐字稿排成段落、正在播的單位、回應的連線、浮動卡片的位置。
// 畫布的移動和縮放在 web/shared/utils/camera.ts。不碰畫面和瀏覽器，方便測試
import { kindAt, type Section, type SectionKind } from '#lib/rule/exchanges.ts';
import type { Sentence } from '#lib/definition/type/unit.ts';
import { clamp, type Rect, type Size } from '../../shared/utils/camera.ts';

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
    else
      out.push({ id: u.id, speaker: u.speaker, start: u.start, units: [u], ...(newSection ? { heading: kind! } : {}) });
    if (kind !== null) lastKind = kind;
  }
  return out;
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

/** 回應的連線：從 y1 到 y2，在文章欄左邊（x0）往左彎出去，越長彎越多但不超過 maxBend。mid 是放說明的點 */
export function edgePath(
  x0: number,
  y1: number,
  y2: number,
  maxBend = 178,
): { d: string; mid: { x: number; y: number } } {
  const bend = Math.min(maxBend, 28 + Math.min(150, Math.abs(y1 - y2) * 0.12));
  return {
    d: `M ${x0} ${y1} C ${x0 - bend} ${y1}, ${x0 - bend} ${y2}, ${x0} ${y2}`,
    mid: { x: x0 - bend * 0.75, y: (y1 + y2) / 2 },
  };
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
  const into = (v: number, len: number, max: number) =>
    len + 2 * margin >= max ? margin : clamp(v, margin, max - len - margin);
  const overlap = (a: Rect, b: Rect) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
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
