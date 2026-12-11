// 探索頁的相機（web/explore/states/explore-camera.svelte.ts）：沒被蓋住的空白、移到單位、跟隨、鍵盤焦點、全部顯示和縮放、小地圖、
// 討論點的圖量好了才移過去。不用 DOM：量好的位置直接給，畫布換成記下視角的假 CameraIO
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ExploreCamera, PANEL_COVER, type CameraIO } from '#lib/web/explore/states/explore-camera.svelte.ts';
import { ExploreController, type ExploreIO } from '#lib/web/explore/states/explore-controller.svelte.ts';
import { READABLE_K, type Rect, type View } from '#lib/web/shared/utils/camera.ts';
import { exchangeView, pointChains } from '#lib/rule/exchanges.ts';
import type { Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { viewOf } from '../../helpers/analysis-view.ts';

const u = (idx: number, speaker: string): Sentence => ({
  id: `s${idx}`,
  idx,
  speaker,
  start: idx * 10,
  end: idx * 10 + 9,
  text: `第${idx}句`,
  cue: idx,
});
const units = [u(0, 'mod'), u(1, 'c1'), u(2, 'c2'), u(3, 'c1'), u(4, 'c2'), u(5, 'c1'), u(6, 'c2')];
const links = new Map<string, UnitLink>([['s2', { replies: [{ unit: 's1', spans: [] }] }]]);
const points = pointChains([{ id: 'p1', title: '甲', units: ['s1', 's2'] }], exchangeView(units, links));
const analysis = viewOf({
  candidates: [
    { id: 'c1', number: 1, name: '甲' },
    { id: 'c2', number: 2, name: '乙' },
  ],
  units,
  points,
});

// 畫布 1400 × 900，小地圖 200 寬；文章欄 720 寬，每個單位隔 300
const box = (i: number): Rect => ({ x: 20, y: 40 + i * 300, w: 500, h: 30 });
const noIO: ExploreIO = {
  move: () => {},
  seek: () => false,
  pause: () => {},
  unpick: () => {},
  hideTip: () => {},
  hideEdge: () => {},
};

let overlays: ReturnType<CameraIO['overlays']>;
let moves: { to: View; ms?: number }[];
let stops: number;
let ctl: ExploreController;
let cam: ExploreCamera;
beforeEach(() => {
  overlays = { map: 200, sheetTop: null };
  moves = [];
  stops = 0;
  ctl = new ExploreController(() => analysis, noIO);
  cam = new ExploreCamera(ctl, {
    // 動畫直接跳到終點
    animate: (to, ms) => (moves.push({ to, ms }), (cam.view = to)),
    stop: () => void stops++,
    overlays: () => overlays,
  });
  cam.vp = { w: 1400, h: 900 };
  cam.world = { w: 1100, h: 2200 };
  cam.article = { x: 0, y: 0, w: 720, h: 2200 };
  cam.units = new Map(units.map((x, i) => [x.id, box(i)]));
});
afterEach(() => ctl.dispose());

/** 單位在畫面上的中間高度和左邊 */
const onScreen = (r: Rect, v: View = cam.view) => ({ midY: (r.y + r.h / 2) * v.k + v.y, left: r.x * v.k + v.x });

test('free space: the open panel covers the left of a wide window, the mini-map the right; a phone loses the sheet at the bottom', () => {
  expect(cam.freeSpace()).toEqual({ left: PANEL_COVER, right: 1400 - 232, top: 0, bottom: 900 });
  cam.panelOpen = false;
  expect(cam.freeSpace().left).toBe(0);
  overlays = { map: 0, sheetTop: null };
  expect(cam.freeSpace().right).toBe(1384);
  cam.vp = { w: 390, h: 800 };
  overlays = { map: 0, sheetTop: 500 };
  expect(cam.freeSpace()).toEqual({ left: 0, right: 390, top: 0, bottom: 492 });
  overlays = { map: 0, sheetTop: 100 }; // 抽屜拉得很高：至少留三成
  expect(cam.freeSpace().bottom).toBe(240);
});

test('start: the first view puts the column in the free space from the top, at most 100 %; before it, a drag is not held back', () => {
  const far = { x: -5000, y: -5000, k: 1 };
  expect(cam.bound(far)).toEqual(far);
  cam.start();
  expect(cam.ready).toBe(true);
  expect(cam.view.k).toBeLessThanOrEqual(1);
  expect(cam.view.x).toBeGreaterThanOrEqual(PANEL_COVER);
  expect(cam.view.y).toBe(24);
  expect(cam.bound(far)).not.toEqual(far);
});

test('move to a unit: the column in the middle of the free space, the unit at its middle height, not below the readable zoom', () => {
  cam.start();
  cam.moveToUnit('s5');
  const { to } = moves.at(-1)!;
  const s = cam.freeSpace();
  expect(onScreen(box(5), to).midY).toBeCloseTo((s.top + s.bottom) / 2);
  expect(to.k).toBeGreaterThanOrEqual(READABLE_K);
  expect(onScreen(box(5), to).left).toBeGreaterThanOrEqual(s.left);
  cam.moveToUnit('nothing');
  expect(moves).toHaveLength(1);
});

test('follow: no move before the first view, nor for a unit in view (unless always), nor while the graph shows', () => {
  cam.follow('s6');
  expect(moves).toHaveLength(0);
  cam.start();
  cam.follow('s1'); // 在最上面，看得到
  expect(moves).toHaveLength(0);
  cam.follow('s1', true);
  expect(moves).toHaveLength(1);
  cam.follow('s6'); // 在下面，看不到
  expect(moves).toHaveLength(2);
  ctl.setMode('chains');
  cam.follow('s0', true);
  expect(moves).toHaveLength(2);
});

test('keyboard focus: a unit in view does not move; a unit under the phone sheet moves up to the middle at the same zoom; both stop following', () => {
  cam.vp = { w: 390, h: 800 };
  overlays = { map: 0, sheetTop: 500 };
  cam.start();
  cam.focusUnit('s0');
  expect([moves.length, ctl.follow]).toEqual([0, true]);
  cam.view = { ...cam.view, y: 0 };
  const k = cam.view.k;
  cam.focusUnit('s3'); // 在抽屜下面
  const { to } = moves.at(-1)!;
  expect([to.k, to.x]).toEqual([k, cam.view.x]);
  expect(onScreen(box(3), to).midY).toBeCloseTo(492 / 2);
  expect(ctl.follow).toBe(false);
});

test('fit all, zoom and the mini-map stop following; fit all fills the free space; the mini-map centres the point and stops the animation', () => {
  cam.start();
  cam.fitAll();
  expect(ctl.follow).toBe(false);
  const s = cam.freeSpace();
  const { to } = moves.at(-1)!;
  expect(to.x).toBeGreaterThanOrEqual(s.left);
  expect(cam.world.h * to.k).toBeLessThanOrEqual(s.bottom - s.top);
  ctl.follow = true;
  cam.zoomBy(1.25);
  expect([ctl.follow, moves.at(-1)!.ms, moves.at(-1)!.to.k]).toEqual([false, 180, to.k * 1.25]);
  ctl.follow = true;
  cam.view = { x: 0, y: 0, k: 1 };
  cam.jump({ x: 300, y: 900 });
  expect([ctl.follow, stops]).toEqual([false, 1]);
  expect(cam.view).toEqual({ k: 1, x: 700 - 300, y: 450 - 900 });
});

test('the graph: the camera waits until the graph of the current point is measured, then moves once, beside the column at the height of its first unit', () => {
  cam.start();
  ctl.setMode('chains');
  cam.showPendingGraph();
  expect(moves).toHaveLength(0); // 還沒量到圖
  const boxes = new Map([
    ['s1', { x: 0, y: 0, w: 300, h: 80 }],
    ['s2', { x: 0, y: 140, w: 300, h: 80 }],
  ]);
  cam.graph = { for: 'other', boxes, size: { w: 300, h: 220 } };
  cam.showPendingGraph();
  expect(moves).toHaveLength(0); // 量到的是別的討論點
  cam.graph = { for: 'p1', boxes, size: { w: 300, h: 220 } };
  expect(cam.graphAt).toEqual({ x: 720 + 320, y: box(1).y });
  expect(cam.boxOf('s2')).toEqual({ x: 1040, y: box(1).y + 140, w: 300, h: 80 });
  cam.showPendingGraph();
  expect(moves).toHaveLength(1);
  expect(ctl.pending).toBeNull();
  cam.showPendingGraph();
  expect(moves).toHaveLength(1);
  // 拖曳留在圖這一區：拖到很遠也拉回來
  const pulled = cam.bound({ ...cam.view, x: 99999 });
  expect(pulled.x).toBeLessThan(99999);
});
