// 畫布的視角：縮放、移動、文章欄和討論點的圖放進空白、拖曳之後拉回來
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  between,
  boundsOf,
  centerColumn,
  centerOn,
  clampView,
  firstView,
  fitView,
  graphView,
  isPhone,
  READABLE_K,
  zoomAt,
} from '#lib/web/shared/utils/camera.ts';

test('view maths: fit, zoom around a point, clamp, center and ease', () => {
  const fit = fitView({ x: 0, y: 0, w: 1000, h: 4000 }, { w: 1000, h: 820 }, { pad: 10 });
  assert.equal(fit.k, 0.2);
  assert.equal(fit.y, 10);
  assert.equal(fit.x, 400);

  const v = { x: 100, y: 50, k: 1 };
  const p = { x: 300, y: 200 };
  const z = zoomAt(v, p, 2, { min: 0.1, max: 3 });
  assert.equal(z.k, 2);
  // 那一點下面的內容沒有動
  assert.equal((p.x - v.x) / v.k, (p.x - z.x) / z.k);
  assert.equal((p.y - v.y) / v.k, (p.y - z.y) / z.k);
  assert.equal(zoomAt(v, p, 10, { min: 0.1, max: 3 }).k, 3);
  assert.equal(zoomAt(v, p, 0.001, { min: 0.1, max: 3 }).k, 0.1);

  const c = centerOn({ x: 0, y: 0, k: 0.2 }, { x: 100, y: 1000, w: 200, h: 40 }, { w: 800, h: 600 });
  assert.equal(c.k, 0.9);
  assert.equal(c.x + 200 * c.k, 400);
  assert.equal(c.y + 1020 * c.k, 300);
  assert.equal(
    centerOn({ x: 0, y: 0, k: 2 }, { x: 0, y: 0, w: 10, h: 10 }, { w: 100, h: 100 }).k,
    2,
    'keeps a closer zoom',
  );

  assert.deepEqual(between(v, z, 0), v);
  assert.deepEqual(between(v, z, 1), z);
});

test('centerColumn: the column fits the space between the panel and the map, centred, the line in the middle of the height', () => {
  const lim = { min: 0.2, max: 2.5 };
  const v = centerColumn({ x: 80, w: 720 }, 1000, { left: 432, right: 1218, top: 0, bottom: 900 }, lim);
  // 空白 786，左右各留 24：欄寬 738 → k = 738 / 720
  assert.ok(Math.abs(v.k - 738 / 720) < 1e-9);
  assert.ok(Math.abs(80 * v.k + v.x - 456) < 1e-6); // 欄的左邊在面板右邊 + 24
  assert.ok(Math.abs((80 + 720) * v.k + v.x - 1194) < 1e-6); // 欄的右邊在小地圖左邊 − 24
  assert.ok(Math.abs(1000 * v.k + v.y - 450) < 1e-6); // 這一行在視窗正中間
  // 空白很窄或很寬：縮放不超過範圍
  assert.equal(centerColumn({ x: 0, w: 720 }, 0, { left: 0, right: 100, top: 0, bottom: 500 }, lim).k, 0.2);
  assert.equal(centerColumn({ x: 0, w: 100 }, 0, { left: 0, right: 5000, top: 0, bottom: 500 }, lim).k, 2.5);
  // 手機的抽屜蓋住下面：這一行在上面空白的中間
  const p = centerColumn({ x: 48, w: 400 }, 500, { left: 0, right: 390, top: 0, bottom: 400 }, lim, { pad: 40 });
  assert.ok(Math.abs(500 * p.k + p.y - 200) < 1e-6);
});

test('centerColumn with a readable minimum: a narrow space does not zoom below it, and the column starts at the left with room for the lines', () => {
  const lim = { min: 0.1, max: 2.5 };
  // 面板和小地圖中間只剩 400：欄寬放進去要 0.35，但不小於 0.65
  const v = centerColumn({ x: 80, w: 720 }, 0, { left: 432, right: 832, top: 0, bottom: 800 }, lim, {
    pad: 72,
    minK: READABLE_K,
  });
  assert.equal(v.k, READABLE_K);
  assert.ok(
    Math.abs(80 * v.k + v.x - (432 + 8)) < 1e-6,
    'the column starts near the panel; it may run past the right edge',
  );
  // 放得下就和沒有最小值一樣
  const w = centerColumn({ x: 80, w: 720 }, 0, { left: 432, right: 1260, top: 0, bottom: 800 }, lim, {
    pad: 72,
    minK: READABLE_K,
  });
  assert.ok(Math.abs(w.k - (828 - 144) / 720) < 1e-9);
});

test('firstView: the column clears the panel and the mini-map, not over 100%, from the top', () => {
  // 1440 寬：面板右邊 432，小地圖左邊 1260
  const v = firstView({ x: 80, w: 720 }, { left: 432, right: 1260, top: 0, bottom: 820 });
  assert.equal(v.k, 1);
  assert.ok((80 + 720) * v.k + v.x <= 1260 - 24 + 1e-6, 'the right end of the column is left of the mini-map');
  assert.ok(80 * v.k + v.x >= 432 + 24 - 1e-6, 'the column starts right of the panel');
  assert.equal(v.y, 24);
  // 1280 寬：放不下 100%，縮小到剛好放進去
  const n = firstView({ x: 80, w: 720 }, { left: 432, right: 1100, top: 0, bottom: 820 });
  assert.ok(Math.abs(n.k - (668 - 48) / 720) < 1e-9);
  assert.ok(Math.abs((80 + 720) * n.k + n.x - (1100 - 24)) < 1e-6);
  // 手機：400 寬的欄放進 390 的畫面
  const p = firstView({ x: 48, w: 400 }, { left: 0, right: 390, top: 0, bottom: 700 }, { pad: 16 });
  assert.ok(Math.abs(p.k - 358 / 400) < 1e-9);
  assert.ok(isPhone(390) && !isPhone(700) && !isPhone(1440));
});

test('boundsOf: the box around all rects; none is null', () => {
  assert.deepEqual(
    boundsOf([
      { x: 10, y: 100, w: 50, h: 20 },
      { x: 0, y: 300, w: 40, h: 30 },
    ]),
    { x: 0, y: 100, w: 60, h: 230 },
  );
  assert.equal(boundsOf([]), null);
});

test('graphView: a small graph at 100 % in the middle; a wide graph zooms out to the readable zoom and starts at its top; a focus box is in the middle', () => {
  const lim = { min: 0.3, max: 2.5 };
  const space = { left: 432, right: 1260, top: 0, bottom: 840 };
  // 小的圖：100%，在空白的正中間
  const small = { x: 1200, y: 500, w: 340, h: 400 };
  const first = { x: 1200, y: 500, w: 340, h: 120 };
  const a = graphView(small, first, null, space, lim);
  assert.equal(a.k, 1);
  assert.ok(Math.abs(1370 + a.x - 846) < 1e-6 && Math.abs(700 + a.y - 420) < 1e-6);
  // 比空白高：從圖的最上面開始（留 32），左右置中
  const tall = { x: 1200, y: 500, w: 708, h: 3000 };
  const b = graphView(tall, { x: 1384, y: 500, w: 340, h: 120 }, null, space, lim);
  assert.equal(b.k, 1);
  assert.ok(Math.abs(500 + b.y - 32) < 1e-6);
  assert.ok(Math.abs(1554 + b.x - 846) < 1e-6, 'the graph is centred across');
  // 比空白寬：縮小到寬度放得下
  const wide = { x: 1200, y: 500, w: 1076, h: 300 };
  const c = graphView(wide, { x: 1568, y: 500, w: 340, h: 120 }, null, space, lim);
  assert.ok(Math.abs(c.k - 764 / 1076) < 1e-9);
  assert.ok(1200 * c.k + c.x >= 432 + 32 - 1e-6 && 2276 * c.k + c.x <= 1260 - 32 + 1e-6);
  // 很寬：停在看得清楚的縮放，第一個方塊左右在中間（但不移到圖的外面）
  const huge = { x: 1200, y: 500, w: 3000, h: 3000 };
  const hf = { x: 2530, y: 500, w: 340, h: 120 };
  const d = graphView(huge, hf, null, space, lim);
  assert.equal(d.k, READABLE_K);
  assert.ok(Math.abs(2700 * d.k + d.x - 846) < 1e-6);
  assert.ok(Math.abs(500 * d.k + d.y - 32) < 1e-6);
  // 有 focus：那個方塊在中間；在圖的邊上就不移到圖外面
  const e = graphView(huge, hf, { x: 2530, y: 2000, w: 340, h: 100 }, space, lim);
  assert.ok(Math.abs(2050 * e.k + e.y - 420) < 1e-6);
  const edge = graphView(huge, hf, { x: 1200, y: 500, w: 340, h: 100 }, space, lim);
  assert.ok(Math.abs(1200 * edge.k + edge.x - (432 + 32)) < 1e-6 && Math.abs(500 * edge.k + edge.y - 32) < 1e-6);
  // 手機：不小於看得清楚的縮放
  const phone = graphView(
    { x: 600, y: 300, w: 708, h: 900 },
    { x: 784, y: 300, w: 340, h: 100 },
    null,
    { left: 0, right: 390, top: 0, bottom: 380 },
    lim,
  );
  assert.equal(phone.k, READABLE_K);
});

test('clampView: a section smaller than the free space stays in it, a larger one covers it; both with some slack', () => {
  const space = { left: 400, right: 1200, top: 0, bottom: 800 };
  const sec = { x: 1000, y: 500, w: 400, h: 2000 };
  // 在裡面：不動
  const ok = { k: 1, x: -400, y: -600 };
  assert.deepEqual(clampView(ok, sec, space), ok);
  // 寬度比空白小：左邊不能離開空白的左邊超過 120，右邊也是
  assert.equal(clampView({ k: 1, x: -2000, y: -600 }, sec, space).x, 400 - 1000 - 120);
  assert.equal(clampView({ k: 1, x: 2000, y: -600 }, sec, space).x, 1200 - 1400 + 120);
  // 高度比空白大：上面的邊不能往下進到空白裡超過 120，下面的邊不能往上超過 120
  assert.equal(clampView({ k: 1, x: -400, y: 900 }, sec, space).y, 0 - 500 + 120);
  assert.equal(clampView({ k: 1, x: -400, y: -9000 }, sec, space).y, 800 - 2500 - 120);
  // 縮放不變
  assert.equal(clampView({ k: 0.5, x: 9000, y: 0 }, sec, space).k, 0.5);
});
