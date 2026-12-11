// 討論點的圖：回應鏈的層、疊成一疊、排成一層一層、方塊之間的線
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { exchangeView, pointChains } from '#lib/rule/exchanges.ts';
import { graphPath, layoutGraph, stackGraph } from '#lib/web/shared/utils/track-graph.ts';
import type { Sentence, UnitLink } from '#lib/definition/type/unit.ts';

const u = (idx: number, speaker: string, text: string, cue = idx): Sentence => ({
  id: `s${idx}`,
  idx,
  speaker,
  start: idx * 10,
  end: idx * 10 + 9,
  text,
  cue,
});

const asks: UnitLink = { asks: true };
const re = (...to: string[]): UnitLink => ({ replies: to.map((unit) => ({ unit, spans: [] })) });
const viewOf = (units: Sentence[], m: Record<string, UnitLink>) => exchangeView(units, new Map(Object.entries(m)));

test('a point without the response of a candidate; a lead-in is above its attack', () => {
  // 媒體問 s0；c1 的回應 s1 不在這個討論點；c2 的 s2 在。另外：鋪陳 s3、攻擊 s4、回應 s5
  const units = [
    u(0, 'other', '請問午餐和機場？'),
    u(1, 'c1', '機場的回答'),
    u(2, 'c2', '午餐的回答'),
    u(3, 'c1', '先講背景'),
    u(4, 'c1', '你的午餐失敗'),
    u(5, 'c2', '沒有失敗'),
  ];
  const view = viewOf(units, { s0: asks, s1: re('s0'), s2: re('s0'), s3: { setup: 's4' }, s4: {}, s5: re('s4') });
  const [chain] = pointChains([{ id: 'p1', title: '營養午餐', units: ['s0', 's2', 's3', 's4', 's5'] }], view);
  assert.deepEqual(
    chain.ids.map((id) => [id, chain.layer[id]]),
    [
      ['s0', 0],
      ['s2', 1],
      ['s3', 0],
      ['s4', 1],
      ['s5', 2],
    ],
  );
});

test('graph layout: a unit is one layer below the units above it; two children are side by side under their parent; a layer is as high as its highest box', () => {
  const chain = {
    ids: ['a', 'b', 'c'],
    edges: [
      { from: 'a', to: 'b', kind: 'reply' as const, spans: [] },
      { from: 'a', to: 'c', kind: 'reply' as const, spans: [] },
    ],
    layer: { a: 0, b: 1, c: 1 },
  };
  const g = layoutGraph(
    chain,
    new Map([
      ['a', 60],
      ['c', 90],
    ]),
    { w: 100, gapX: 20, gapY: 50, minH: 40 },
  );
  assert.deepEqual(Object.fromEntries(g.boxes), {
    a: { x: 60, y: 0, w: 100, h: 60 }, // 在兩個回應的正中間
    b: { x: 0, y: 110, w: 100, h: 40 }, // 還沒量到高度：minH
    c: { x: 120, y: 110, w: 100, h: 90 },
  });
  assert.deepEqual(g.size, { w: 220, h: 200 });
});

test('graph layout: a unit with two parents is below the middle of them; one unit alone; an empty chain', () => {
  const edges = [
    { from: 'a', to: 'c', kind: 'reply' as const, spans: [] },
    { from: 'b', to: 'c', kind: 'reply' as const, spans: [] },
  ];
  const g = layoutGraph({ ids: ['a', 'b', 'c'], edges, layer: { a: 0, b: 0, c: 1 } }, new Map(), {
    w: 100,
    gapX: 20,
    gapY: 50,
    minH: 40,
  });
  assert.deepEqual(
    [...g.boxes].map(([id, b]) => [id, b.x, b.y]),
    [
      ['a', 0, 0],
      ['b', 120, 0],
      ['c', 60, 90],
    ],
  );
  assert.deepEqual(g.size, { w: 220, h: 130 });
  // 鋪陳接在它的單位上面：一直線
  const line = layoutGraph(
    {
      ids: ['x', 'y', 'z'],
      edges: [
        { from: 'x', to: 'y', kind: 'setup', spans: [] },
        { from: 'y', to: 'z', kind: 'reply', spans: [] },
      ],
      layer: { x: 0, y: 1, z: 2 },
    },
    new Map(),
  );
  assert.deepEqual(
    [...line.boxes.values()].map((b) => [b.x, b.y]),
    [
      [0, 0],
      [0, 144],
      [0, 288],
    ],
  ); // 預設：寬 340、最小高度 80、上下相隔 64
  assert.deepEqual(line.size, { w: 340, h: 368 });
  const one = layoutGraph({ ids: ['q'], edges: [], layer: { q: 0 } }, new Map([['q', 120]]));
  assert.deepEqual(
    [one.boxes.get('q'), one.size],
    [
      { x: 0, y: 0, w: 340, h: 120 },
      { w: 340, h: 120 },
    ],
  );
  const none = layoutGraph({ ids: [], edges: [], layer: {} }, new Map());
  assert.deepEqual([none.boxes.size, none.size], [0, { w: 340, h: 0 }]);
});

test('graph layout: boxes of one layer never overlap, also with crossing links', () => {
  const ids = ['q1', 'q2', 'a', 'b', 'c', 'd'];
  const mk = (from: string, to: string) => ({ from, to, kind: 'reply' as const, spans: [] });
  const g = layoutGraph(
    {
      ids,
      edges: [mk('q1', 'a'), mk('q1', 'b'), mk('q2', 'b'), mk('q2', 'c'), mk('q1', 'd'), mk('q2', 'd')],
      layer: { q1: 0, q2: 0, a: 1, b: 1, c: 1, d: 1 },
    },
    new Map(),
    { w: 100, gapX: 20 },
  );
  for (const layer of [
    ['q1', 'q2'],
    ['a', 'b', 'c', 'd'],
  ]) {
    const xs = layer.map((id) => g.boxes.get(id)!.x).sort((p, q) => p - q);
    xs.forEach((x, k) => k && assert.ok(x - xs[k - 1] >= 120 - 1e-9, `${layer.join()}: ${xs.join()}`));
  }
  assert.ok(Math.min(...[...g.boxes.values()].map((b) => b.x)) >= 0);
  assert.equal(g.size.w, Math.max(...[...g.boxes.values()].map((b) => b.x + b.w)));
});

test('graph path: from the middle of the bottom of the upper box to the middle of the top of the lower box', () => {
  const near = graphPath({ x: 0, y: 0, w: 100, h: 40 }, { x: 200, y: 100, w: 100, h: 40 });
  assert.equal(near.d, 'M 50 40 C 50 70, 250 70, 250 100');
  // 上下相隔不到兩個 tagUp：標記在線的中點
  assert.equal(near.mid.y, 70);
  assert.ok(Math.abs(near.mid.x - 150) < 0.01, `x ${near.mid.x}`);
  assert.match(
    graphPath({ x: 0, y: 0, w: 100, h: 40 }, { x: 0, y: 50, w: 100, h: 40 }).d,
    /^M 50 40 C 50 64, 50 26, 50 50$/,
  ); // 很近：彎度至少 24
});

test('graph path: on a tall line the tag is on the curve a fixed distance above the lower box, not at the middle', () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 200, y: 240, w: 100, h: 40 };
  const tall = graphPath(a, b);
  assert.equal(tall.d, 'M 50 40 C 50 140, 250 140, 250 240');
  assert.equal(tall.mid.y, 208); // 下面的方塊上方 32
  // 在線上：同一個 t 的 x（這條線的 y 是 40 + 200(1.5t(1-t) + t³)，x 是 50 + 200(3t² - 2t³)）
  const t = (tall.mid.x - 50) / 200;
  assert.ok(t > 0.5 && t < 1, `past the middle, before the end: ${tall.mid.x}`);
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 40; k++) {
    const m = (lo + hi) / 2;
    if (3 * m * m - 2 * m ** 3 < t) lo = m;
    else hi = m;
  }
  assert.ok(Math.abs(40 + 200 * (1.5 * lo * (1 - lo) + lo ** 3) - 208) < 0.01, 'the tag is a point of the curve');
  // tagUp 可以改；剛好兩個 tagUp 高的線還是中點
  assert.equal(graphPath(a, b, 10).mid.y, 230);
  assert.ok(graphPath(a, b, 10).mid.x > tall.mid.x);
  assert.equal(graphPath(a, b, 100).mid.y, 140);
  assert.equal(graphPath(a, b, 150).mid.y, 140);
  // 直的線：x 不變
  assert.equal(graphPath(a, { ...b, x: 0 }).mid.x, 50);
});

const rp = (from: string, to: string, spans: [number, number][] = [], via?: true) => ({
  from,
  to,
  kind: 'reply' as const,
  spans,
  ...(via ? { via } : {}),
});
const su = (from: string, to: string) => ({ from, to, kind: 'setup' as const, spans: [] as [number, number][] });
const turns = (m: Record<string, number>) => (id: string) => m[id];

test('stack graph: units of one turn that reply to the same units are one stack; the lines between two stacks are one edge with every link', () => {
  // q（第 0 輪）；a1、a2（第 1 輪）都回應 q；f（第 2 輪）回應 a1；b（第 3 輪）回應 f 和 q
  const edges = [rp('q', 'a1', [[0, 3]]), rp('q', 'a2'), rp('a1', 'f'), rp('f', 'b'), rp('q', 'b', [[3, 6]])];
  const g = stackGraph({ ids: ['q', 'a1', 'a2', 'f', 'b'], edges }, turns({ q: 0, a1: 1, a2: 1, f: 2, b: 3 }));
  assert.deepEqual(g.stacks, [
    { id: 'q', ids: ['q'] },
    { id: 'a1', ids: ['a1', 'a2'] },
    { id: 'f', ids: ['f'] },
    { id: 'b', ids: ['b'] },
  ]);
  assert.deepEqual(
    [...g.stackOf],
    [
      ['q', 'q'],
      ['a1', 'a1'],
      ['a2', 'a1'],
      ['f', 'f'],
      ['b', 'b'],
    ],
  );
  assert.deepEqual(g.edges, [
    { from: 'q', to: 'a1', kind: 'reply', via: false, links: [edges[0], edges[1]] },
    { from: 'a1', to: 'f', kind: 'reply', via: false, links: [edges[2]] },
    { from: 'f', to: 'b', kind: 'reply', via: false, links: [edges[3]] },
    { from: 'q', to: 'b', kind: 'reply', via: false, links: [edges[4]] },
  ]);
  assert.deepEqual(g.layer, { q: 0, a1: 1, f: 2, b: 3 });
});

test('stack graph: units of one turn that reply to different units of one stack are one stack; units that reply to different stacks, and units of different turns, are separate stacks', () => {
  // q1、q2 一疊，p 是另一輪。a、b 同一輪：a 回應 q1，b 回應 q1 和 q2（都是同一疊）；e 同一輪但回應 p；c 在後面一輪也回應 q1；d 和 c 同一輪、沒有回應任何單位
  const g = stackGraph(
    {
      ids: ['p', 'q1', 'q2', 'a', 'b', 'e', 'c', 'd'],
      edges: [rp('q1', 'a'), rp('q1', 'b'), rp('q2', 'b'), rp('p', 'e'), rp('q1', 'c')],
    },
    turns({ p: -1, q1: 0, q2: 0, a: 1, b: 1, e: 1, c: 3, d: 3 }),
  );
  assert.deepEqual(
    g.stacks.map((s) => s.ids),
    [['p'], ['q1', 'q2'], ['a', 'b'], ['e'], ['c'], ['d']],
  );
  assert.deepEqual(
    g.edges.map((e) => [e.from, e.to, e.links.length]),
    [
      ['q1', 'a', 3],
      ['p', 'e', 1],
      ['q1', 'c', 1],
    ],
  );
  assert.deepEqual(g.layer, { p: 0, q1: 0, a: 1, e: 1, c: 1, d: 0 });
});

test('stack graph: a lead-in is in the stack of its unit when both are in one turn, with no line; a lead-in of another turn keeps its dashed line', () => {
  // 同一輪：l 為 q 鋪陳，r 回應 q
  const same = stackGraph({ ids: ['l', 'q', 'r'], edges: [rp('q', 'r'), su('l', 'q')] }, turns({ l: 0, q: 0, r: 1 }));
  assert.deepEqual(same.stacks, [
    { id: 'l', ids: ['l', 'q'] },
    { id: 'r', ids: ['r'] },
  ]);
  assert.deepEqual(same.edges, [{ from: 'l', to: 'r', kind: 'reply', via: false, links: [rp('q', 'r')] }]);
  assert.deepEqual(same.layer, { l: 0, r: 1 });
  // l 回應了 x，所以和 q 不是一疊：鋪陳的線留著
  const apart = stackGraph(
    { ids: ['x', 'l', 'q', 'r'], edges: [rp('x', 'l'), rp('q', 'r'), su('l', 'q')] },
    turns({ x: 0, l: 1, q: 1, r: 2 }),
  );
  assert.deepEqual(
    apart.stacks.map((s) => s.ids),
    [['x'], ['l'], ['q'], ['r']],
  );
  assert.deepEqual(
    apart.edges.map((e) => [e.from, e.to, e.kind]),
    [
      ['x', 'l', 'reply'],
      ['q', 'r', 'reply'],
      ['l', 'q', 'setup'],
    ],
  );
  assert.deepEqual(apart.layer, { x: 0, l: 1, q: 2, r: 3 });
});

test('stack graph: a joined edge is a reply edge when one of its links is a reply, and indirect only when all its links are', () => {
  // a1、a2 一疊（都回應 q）；b1、b2 一疊（都回應 a1）；a2 也為 b1 鋪陳：a 疊到 b 疊的線有回應也有鋪陳
  const mixed = stackGraph(
    {
      ids: ['q', 'a1', 'a2', 'b1', 'b2'],
      edges: [rp('q', 'a1'), rp('q', 'a2'), su('a2', 'b1'), rp('a1', 'b1'), rp('a1', 'b2', [], true)],
    },
    turns({ q: 0, a1: 1, a2: 1, b1: 2, b2: 2 }),
  );
  assert.deepEqual(
    mixed.edges.map((e) => [e.from, e.to, e.kind, e.via, e.links.length]),
    [
      ['q', 'a1', 'reply', false, 2],
      ['a1', 'b1', 'reply', false, 3],
    ],
  );
  const via = stackGraph(
    { ids: ['q', 'a', 'b'], edges: [rp('q', 'a', [], true), rp('q', 'b', [], true)] },
    turns({ q: 0, a: 1, b: 1 }),
  );
  assert.deepEqual(
    via.edges.map((e) => [e.from, e.to, e.via, e.links.length]),
    [['q', 'a', true, 2]],
  );
});

test('stack graph: a top stack is one layer above its nearest lower stack; edges to units outside the chain do not count', () => {
  // q → a → f → b；late（最上層）只接到 b：放在 b 的上一層，不是第 0 層
  const g = stackGraph(
    {
      ids: ['q', 'a', 'f', 'late', 'b'],
      edges: [rp('q', 'a'), rp('a', 'f'), rp('f', 'b'), rp('late', 'b'), rp('gone', 'a'), rp('b', 'gone')],
    },
    turns({ q: 0, a: 1, f: 2, late: 2, b: 3 }),
  );
  assert.deepEqual(
    g.stacks.map((s) => s.ids),
    [['q'], ['a'], ['f'], ['late'], ['b']],
  );
  assert.deepEqual(
    g.edges.map((e) => [e.from, e.to]),
    [
      ['q', 'a'],
      ['a', 'f'],
      ['f', 'b'],
      ['late', 'b'],
    ],
  );
  assert.deepEqual(g.layer, { q: 0, a: 1, f: 2, late: 2, b: 3 });
  const empty = stackGraph({ ids: [], edges: [] }, () => 0);
  assert.deepEqual([empty.stacks, empty.edges, empty.layer, empty.stackOf.size], [[], [], {}, 0]);
});

test('layoutGraph：沒有線連在一起的幾群各排各的，由上到下放', () => {
  const mk = (from: string, to: string) => ({ from, to, kind: 'reply' as const, spans: [] });
  const g = layoutGraph(
    { ids: ['a', 'b', 'x', 'y'], edges: [mk('a', 'b'), mk('x', 'y')], layer: { a: 0, b: 1, x: 0, y: 1 } },
    new Map([['a', 300]]),
    { w: 100, gapX: 20, gapY: 50, minH: 40 },
  );
  // 第二群在第一群下面，不是旁邊：很高的 a 不會把 x 到 y 的線拉長
  assert.equal(g.boxes.get('x')!.y, g.boxes.get('b')!.y + 40 + 50);
  assert.equal(g.boxes.get('y')!.y - (g.boxes.get('x')!.y + 40), 50);
  assert.equal(g.boxes.get('x')!.x, 0);
  assert.equal(g.size.w, 100);
  assert.equal(g.size.h, 300 + 50 + 40 + 50 + 40 + 50 + 40);
});

test('layoutGraph、graphPath：跨過一層的線在中間那一層有自己的位置，不穿過方塊', () => {
  const mk = (from: string, to: string) => ({ from, to, kind: 'reply' as const, spans: [] });
  const g = layoutGraph(
    { ids: ['q', 'a', 'b'], edges: [mk('q', 'a'), mk('a', 'b'), mk('q', 'b')], layer: { q: 0, a: 1, b: 2 } },
    new Map(),
    { w: 100, gapX: 20, gapY: 50, minH: 40 },
  );
  const route = g.routes.get('q>b')!;
  assert.equal(route.length, 1);
  const a = g.boxes.get('a')!;
  assert.equal(route[0].y, a.y);
  assert.equal(route[0].h, 40);
  assert.ok(route[0].x < a.x || route[0].x > a.x + a.w); // 在 a 的旁邊
  assert.equal(g.routes.has('q>a'), false);
  const p = graphPath(g.boxes.get('q')!, g.boxes.get('b')!, 32, { floor: g.floor.get('q'), mids: route });
  assert.ok(p.d.includes(`L ${route[0].x} ${route[0].y + route[0].h}`));
  // floor：比同一層矮的方塊，線先直直往下
  assert.match(
    graphPath({ x: 0, y: 0, w: 100, h: 40 }, { x: 200, y: 150, w: 100, h: 40 }, 32, { floor: 100 }).d,
    /^M 50 40 L 50 100 C /,
  );
});
