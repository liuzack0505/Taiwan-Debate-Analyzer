// 討論點的圖（TrackGraph）：單位疊成一疊一疊、排成一層一層，和方塊之間的線。純函式
import type { Chain, GraphEdge } from '#lib/rule/exchanges.ts';
import type { Size } from './camera.ts';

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
export function layoutGraph(
  chain: LayoutChain,
  heights: ReadonlyMap<string, number>,
  opts: LayoutOpts = {},
): GraphLayout {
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
    const g = layoutGroup(
      {
        ids,
        edges: chain.edges.filter((e) => inside.has(e.from)),
        layer: Object.fromEntries(ids.map((id) => [id, (chain.layer[id] ?? 0) - min])),
      },
      heights,
      opts,
    );
    for (const [id, b] of g.boxes) out.boxes.set(id, { ...b, y: b.y + y });
    for (const [id, f] of g.floor) out.floor.set(id, f + y);
    for (const [k, r] of g.routes)
      out.routes.set(
        k,
        r.map((b) => ({ ...b, y: b.y + y })),
      );
    out.size.w = Math.max(out.size.w, g.size.w);
    y += g.size.h + gap;
  }
  out.size.h = y - gap;
  return out;
}

function layoutGroup(
  chain: LayoutChain,
  heights: ReadonlyMap<string, number>,
  { w = 340, gapX = 28, gapY = 64, minH = 80 }: LayoutOpts,
): GraphLayout {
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
  return {
    boxes,
    size: { w: Math.max(w, ...all.map((b) => b.x + b.w + (b.w ? 0 : PASS_W / 2))), h: Math.max(0, y - gapY) },
    floor,
    routes,
  };
}

/**
 * 圖上一條線的路徑：從上面方塊的下緣中間到下面方塊的上緣中間。
 * floor：上面方塊那一層的下緣（線先直直往下到那裡才彎）；mids：線在中間每一層經過的位置（直直穿過那一層）
 */
export function graphPath(
  a: GraphBox,
  b: GraphBox,
  tagUp = 32,
  { floor, mids = [] }: { floor?: number; mids?: readonly GraphBox[] } = {},
): { d: string; mid: { x: number; y: number } } {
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
  const at = (t: number, p0: number, p1: number, p2: number, p3: number) =>
    (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const t = (lo + hi) / 2;
    if (at(t, y1, y1 + c, y2 - c, y2) < want) lo = t;
    else hi = t;
  }
  return { d: `${d} C ${x1} ${y1 + c}, ${x2} ${y2 - c}, ${x2} ${y2}`, mid: { x: at(lo, x1, x1, x2, x2), y: want } };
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
  for (const s of [...stacks].reverse())
    if (!above.has(s.id) && below.has(s.id))
      layer[s.id] = Math.max(0, Math.min(...below.get(s.id)!.map((x) => layer[x])) - 1);
  return { stacks, stackOf, edges: out, layer };
}
