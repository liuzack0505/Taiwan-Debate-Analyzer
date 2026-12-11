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

export function fitView(bounds: Rect, vp: Size, { pad = 40, max = 1 }: { pad?: number; max?: number } = {}): View {
  const k = Math.min(max, (vp.w - 2 * pad) / Math.max(1, bounds.w), (vp.h - 2 * pad) / Math.max(1, bounds.h));
  return { k, x: (vp.w - bounds.w * k) / 2 - bounds.x * k, y: (vp.h - bounds.h * k) / 2 - bounds.y * k };
}

export function zoomAt(view: View, p: { x: number; y: number }, factor: number, limits: Limits): View {
  const k = clamp(view.k * factor, limits.min, limits.max);
  const wx = (p.x - view.x) / view.k;
  const wy = (p.y - view.y) / view.k;
  return { k, x: p.x - wx * k, y: p.y - wy * k };
}

export function centerOn(
  view: View,
  r: Rect,
  vp: Size,
  { minK = 0.9, max = 2.5 }: { minK?: number; max?: number } = {},
): View {
  const k = clamp(Math.max(view.k, minK), 0, max);
  return { k, x: vp.w / 2 - (r.x + r.w / 2) * k, y: vp.h / 2 - (r.y + r.h / 2) * k };
}

export function between(a: View, b: View, t: number): View {
  const e = 1 - (1 - t) ** 3;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e };
}

export const PHONE_MAX = 700;
export const isPhone = (w: number) => w < PHONE_MAX;
/** 文章的字 19 px × 0.65 ≈ 12 px */
export const READABLE_K = 0.65;

export interface Space {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function columnZoom(colW: number, space: Space, limits: Limits, pad: number, minK: number): number {
  return clamp(Math.max(minK, (space.right - space.left - 2 * pad) / Math.max(1, colW)), limits.min, limits.max);
}

/** 放不下（字要看得清楚）就靠左，左邊留給回應的連線 */
function columnX(col: { x: number; w: number }, space: Space, k: number, pad: number): number {
  const free = space.right - space.left;
  const w = col.w * k;
  const left = w + 2 * pad <= free ? space.left + (free - w) / 2 : space.left + clamp(free - w, 8, pad);
  return left - col.x * k;
}

export function centerColumn(
  col: { x: number; w: number },
  y: number,
  space: Space,
  limits: Limits,
  { pad = 24, minK = 0 }: { pad?: number; minK?: number } = {},
): View {
  const k = columnZoom(col.w, space, limits, pad, minK);
  return { k, x: columnX(col, space, k, pad), y: (space.top + space.bottom) / 2 - y * k };
}

export function firstView(
  col: { x: number; w: number },
  space: Space,
  { pad = 24, top = 24 }: { pad?: number; top?: number } = {},
): View {
  const k = Math.min(1, Math.max(0.05, (space.right - space.left - 2 * pad) / Math.max(1, col.w)));
  return { k, x: columnX(col, space, k, pad), y: space.top + top };
}

export function boundsOf(rects: readonly Rect[]): Rect | null {
  if (!rects.length) return null;
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  return { x, y, w: right - x, h: bottom - y };
}

export function graphView(
  graph: Rect,
  first: Rect,
  focus: Rect | null,
  space: Space,
  limits: Limits,
  { pad = 32, minK = READABLE_K }: { pad?: number; minK?: number } = {},
): View {
  const freeW = Math.max(1, space.right - space.left);
  const freeH = Math.max(1, space.bottom - space.top);
  const k = clamp(
    Math.min(1, Math.max(minK, (freeW - 2 * pad) / Math.max(1, graph.w))),
    Math.min(limits.min, 1),
    limits.max,
  );
  const fitsW = graph.w * k + 2 * pad <= freeW + 1e-6;
  const fitsH = graph.h * k + 2 * pad <= freeH + 1e-6;
  const axis = (g0: number, gLen: number, lo: number, len: number, fits: boolean, target: number | null) => {
    if (fits) return lo + (len - gLen * k) / 2 - g0 * k;
    if (target === null) return lo + pad - g0 * k;
    return clamp(lo + len / 2 - target * k, lo + len - pad - (g0 + gLen) * k, lo + pad - g0 * k);
  };
  const t = focus ?? first;
  return {
    k,
    x: axis(graph.x, graph.w, space.left, freeW, fitsW, t.x + t.w / 2),
    y: axis(graph.y, graph.h, space.top, freeH, fitsH, focus ? focus.y + focus.h / 2 : null),
  };
}

/** 一個方向上：這一區比空白小就留在空白裡，比空白大就蓋滿空白（邊不進到空白裡面）；兩種都多給 slack 的餘裕 */
export function clampView(view: View, section: Rect, space: Space, slack = 120): View {
  const axis = (v: number, s0: number, sLen: number, lo: number, hi: number) => {
    const a = lo - s0 * view.k;
    const b = hi - (s0 + sLen) * view.k;
    return clamp(v, Math.min(a, b) - slack, Math.max(a, b) + slack);
  };
  return {
    k: view.k,
    x: axis(view.x, section.x, section.w, space.left, space.right),
    y: axis(view.y, section.y, section.h, space.top, space.bottom),
  };
}
