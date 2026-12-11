// 畫布的視角（相機）：位置和縮放的計算，和畫面上沒被蓋住的空白（Space）裡要怎麼放文章欄和討論點的圖。
// 純函式，不碰畫面和瀏覽器，方便測試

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
export function centerOn(
  view: View,
  r: Rect,
  vp: Size,
  { minK = 0.9, max = 2.5 }: { minK?: number; max?: number } = {},
): View {
  const k = clamp(Math.max(view.k, minK), 0, max);
  return { k, x: vp.w / 2 - (r.x + r.w / 2) * k, y: vp.h / 2 - (r.y + r.h / 2) * k };
}

/** 兩個視角之間的中間（t 從 0 到 1），動畫用；緩出 */
export function between(a: View, b: View, t: number): View {
  const e = 1 - (1 - t) ** 3;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e };
}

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

/** 一打開的視角：文章欄放進空白（不蓋到面板和小地圖），不放大超過 100%，從最上面開始 */
export function firstView(
  col: { x: number; w: number },
  space: Space,
  { pad = 24, top = 24 }: { pad?: number; top?: number } = {},
): View {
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
 * 一個討論點的圖的視角（探索頁）。縮放 100%；圖比空白寬就縮小到寬度放得下（左右各留 pad），但不小於 minK。
 * 沒有 focus：整張圖放得下就放在空白的正中間；放不下就從圖的最上面開始，第一個方塊（first）左右置中。
 * 有 focus（從逐字稿或「回頭提」過來的方塊）：那個方塊放在空白的中間，但不移到圖的範圍外面
 */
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
  // 一個方向上：放得下就置中；放不下就讓 target 在中間，但圖的邊不離開空白的邊（留 pad）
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

/**
 * 使用者拖曳或縮放之後，把視角拉回來：畫布上的一區（section）不能離開沒被蓋住的空白超過 slack。
 * 一個方向上：這一區比空白小就留在空白裡，比空白大就蓋滿空白（邊不進到空白裡面）；兩種都多給 slack 的餘裕
 */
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
