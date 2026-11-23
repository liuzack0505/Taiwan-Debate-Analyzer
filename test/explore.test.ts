// 探索頁的純函式：段落、回應鏈的清單、連線的說明、畫布的縮放
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { exchangeView, judgmentKey, pointChains } from '../src/lib/shared/exchanges.ts';
import { between, boundsOf, centerColumn, centerOn, chainRows, chainTree, chainView, edgeDetail, edgePath, firstView, fitView, graphPath, isPhone, layoutGraph, markSpans, stackGraph, paragraphs, placeCard, preview, READABLE_K, unitAt, unitCard, zoomAt } from '../src/lib/shared/explore.ts';
import { effJudgment } from '../src/lib/shared/label-edits.ts';
import type { Sentence, UnitLink } from '../src/lib/shared/types.ts';

const u = (idx: number, speaker: string, text: string, cue = idx): Sentence => ({ id: `s${idx}`, idx, speaker, start: idx * 10, end: idx * 10 + 9, text, cue });

test('paragraphs: one per run of a speaker, a new one with a heading where the section changes', () => {
  const units = [u(0, 'mod', '歡迎'), u(1, 'c1', '我是一號'), u(2, 'c1', '我的政見'), u(3, 'c1', '請問二號？'), u(4, 'c2', '我回答'), u(5, 'mod', '下一題')];
  const sections = [
    { from: 0, to: 2, kind: 'statement' as const },
    { from: 3, to: 5, kind: 'cross' as const },
  ];
  const ps = paragraphs(units, sections);
  assert.deepEqual(
    ps.map((p) => [p.speaker, p.units.map((x) => x.id), p.heading ?? '']),
    [
      ['mod', ['s0'], 'statement'],
      ['c1', ['s1', 's2'], ''],
      ['c1', ['s3'], 'cross'],
      ['c2', ['s4'], ''],
      ['mod', ['s5'], ''],
    ]
  );
  assert.equal(ps[1].start, 10);
  assert.ok(paragraphs(units, null).every((p) => !p.heading), 'no sections, no headings');
  assert.equal(paragraphs(units, null).length, 4);
});

test('preview keeps the first words', () => {
  assert.equal(preview('短的'), '短的');
  assert.equal(preview('一二三四五六七八九十一二三四五六七八九十多出來', 20), '一二三四五六七八九十一二三四五六七八九十…');
});

const asks: UnitLink = { asks: true };
const re = (...to: string[]): UnitLink => ({ replies: to.map((unit) => ({ unit, spans: [] })) });
const viewOf = (units: Sentence[], m: Record<string, UnitLink>) => exchangeView(units, new Map(Object.entries(m)));

test('chain rows: the title of the point, its first unit, its size and the verdicts of its questions, with the user edit', () => {
  const units = [u(0, 'c1', '請問你知道斯文裡二期整合了幾年？'), u(1, 'c2', '謝謝'), u(2, 'c1', '你的回答有搭嗎'), u(3, 'c2', '有'), u(4, 'c1', '另一題？'), u(5, 'c2', '回答')];
  const view = viewOf(units, { s0: asks, s1: re('s0'), s2: re('s1'), s3: re('s2'), s4: asks, s5: re('s4') });
  const chains = pointChains([{ id: 'p1', title: '斯文裡二期', units: ['s0', 's1', 's2', 's3'] }, { id: 'p2', title: '另一題', units: ['s4', 's5'] }], view);
  const byId = new Map(units.map((x) => [x.id, x]));
  const judgments = new Map([[judgmentKey('s0', 'c2'), { answered: 'none', nonReply: 'deflect' }]]);
  const edits = new Map([[judgmentKey('s0', 'c2'), { answered: 'reply' }]]);
  const rows = chainRows(chains, byId, [...judgments.keys()], (k) => effJudgment(k, judgments, edits));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { id: 'p1', title: '斯文裡二期', start: 0, speaker: 'c1', preview: '請問你知道斯文裡二期整合了幾年？', size: 4, verdicts: [{ key: 's0:c2', question: 's0', cand: 'c2', answered: 'reply' }] });
  assert.deepEqual(rows[1].verdicts, []);
});

test('chain tree: replies under the unit they point at in time order, role tags from the links, the reaction kind, verdicts on the first response of the candidate', () => {
  // s0 問（c1）→ s1 回應（c2）→ s2 反應（c1，追問）→ s4 回應（c2）；s0 → s3 回應（c2，第二個回應單位）；s0 → s5 回應（c3）
  const units = [u(0, 'c1', '請問？'), u(1, 'c2', '答一'), u(2, 'c1', '你沒有回答？'), u(3, 'c2', '答二'), u(4, 'c2', '再答'), u(5, 'c3', '我也回答')];
  const view = viewOf(units, { s0: asks, s1: re('s0'), s2: { asks: true, ...re('s1') }, s3: re('s0'), s4: re('s2'), s5: re('s0') });
  const [chain] = pointChains([{ id: 'p1', title: '一題', units: units.map((x) => x.id) }], view);
  const byId = new Map(units.map((x) => [x.id, x]));
  const verdicts: Record<string, { answered: string; nonReply: null }> = { 's0:c2': { answered: 'none', nonReply: null }, 's0:c3': { answered: 'reply', nonReply: null } };
  const tree = chainTree(chain, byId, { roles: view, judgmentKeys: Object.keys(verdicts), judgmentOf: (k) => verdicts[k] ?? null, reactionOf: (id) => (id === 's2' ? 'challenges' : null) });
  assert.deepEqual(
    tree.map((r) => [r.id, r.depth, r.parent]),
    [
      ['s0', 0, null],
      ['s1', 1, 's0'],
      ['s2', 2, 's1'],
      ['s4', 3, 's2'],
      ['s3', 1, 's0'],
      ['s5', 1, 's0'],
    ]
  );
  const at = Object.fromEntries(tree.map((r) => [r.id, r.verdicts.map((v) => `${v.key}=${v.answered}`)]));
  assert.deepEqual(at.s1, ['s0:c2=none'], 'on the first response row of c2, not on s3 or s4');
  assert.deepEqual([at.s3, at.s4, at.s0], [[], [], []]);
  assert.deepEqual(at.s5, ['s0:c3=reply']);
  assert.deepEqual(tree.map((r) => r.reaction), [undefined, undefined, 'challenges', undefined, undefined, undefined]);
});

test('a point without the response of a candidate: the verdict goes to the question row; a lead-in is above its attack', () => {
  // 媒體問 s0；c1 的回應 s1 不在這個討論點；c2 的 s2 在。另外：鋪陳 s3、攻擊 s4、回應 s5
  const units = [u(0, 'other', '請問午餐和機場？'), u(1, 'c1', '機場的回答'), u(2, 'c2', '午餐的回答'), u(3, 'c1', '先講背景'), u(4, 'c1', '你的午餐失敗'), u(5, 'c2', '沒有失敗')];
  const view = viewOf(units, { s0: asks, s1: re('s0'), s2: re('s0'), s3: { setup: 's4' }, s4: {}, s5: re('s4') });
  const [chain] = pointChains([{ id: 'p1', title: '營養午餐', units: ['s0', 's2', 's3', 's4', 's5'] }], view);
  const byId = new Map(units.map((x) => [x.id, x]));
  const judgmentOf = () => ({ answered: 'reply', nonReply: null });
  const tree = chainTree(chain, byId, { roles: view, judgmentKeys: ['s0:c1', 's0:c2'], judgmentOf });
  assert.deepEqual(tree.map((r) => [r.id, r.depth]), [['s0', 0], ['s2', 1], ['s3', 0], ['s4', 1], ['s5', 2]]);
  assert.deepEqual(tree.map((r) => r.verdicts.map((v) => v.cand)), [['c1'], ['c2'], [], [], []]);
});

test('edge detail: the tag of the later unit, the verdict for a response to a judged question, the kind of a reaction', () => {
  const q = u(0, 'c1', '請問？');
  const a = u(1, 'c2', '我不回答');
  const f = u(2, 'c1', '你沒有回答');
  const b = u(3, 'c2', '好，我回答');
  const r = u(4, 'c1', '還是沒有');
  const view = viewOf([q, a, f, b, r], { s0: asks, s1: re('s0'), s2: re('s1'), s3: re('s2', 's0'), s4: re('s1') });
  const judgments = new Map([[judgmentKey('s0', 'c2'), { answered: 'none', nonReply: 'deflect' }]]);
  const opts = { roles: view, judgmentOf: (k: string) => effJudgment(k, judgments, null), reactionOf: (id: string) => (id === 's2' ? 'challenges' : null) };
  assert.deepEqual(edgeDetail(a, q, opts), { child: 's1', parent: 's0', answered: 'none', nonReply: 'deflect' });
  assert.deepEqual(edgeDetail(f, a, opts), { child: 's2', parent: 's1', reaction: 'challenges' });
  // 回應一個反應，也回應問題：這條線的判斷是上面最近的那個問題的
  assert.deepEqual(edgeDetail(b, f, opts), { child: 's3', parent: 's2', answered: 'none', nonReply: 'deflect' });
  // 沒有判斷種類的反應：只有標籤
  assert.deepEqual(edgeDetail(r, a, opts), { child: 's4', parent: 's1' });
});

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
  assert.equal(centerOn({ x: 0, y: 0, k: 2 }, { x: 0, y: 0, w: 10, h: 10 }, { w: 100, h: 100 }).k, 2, 'keeps a closer zoom');

  assert.deepEqual(between(v, z, 0), v);
  assert.deepEqual(between(v, z, 1), z);
});

test('unitAt: the last unit that started; between two units the earlier one; null before the first', () => {
  const us = [{ id: 'a', start: 10, end: 12 }, { id: 'b', start: 15, end: 20 }, { id: 'c', start: 20, end: 30 }];
  assert.equal(unitAt(us, 5), null);
  assert.equal(unitAt(us, 10)?.id, 'a');
  assert.equal(unitAt(us, 11)?.id, 'a');
  assert.equal(unitAt(us, 13)?.id, 'a'); // 兩個單位中間
  assert.equal(unitAt(us, 20)?.id, 'c');
  assert.equal(unitAt(us, 999)?.id, 'c');
  assert.equal(unitAt([], 3), null);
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
  const v = centerColumn({ x: 80, w: 720 }, 0, { left: 432, right: 832, top: 0, bottom: 800 }, lim, { pad: 72, minK: READABLE_K });
  assert.equal(v.k, READABLE_K);
  assert.ok(Math.abs(80 * v.k + v.x - (432 + 8)) < 1e-6, 'the column starts near the panel; it may run past the right edge');
  // 放得下就和沒有最小值一樣
  const w = centerColumn({ x: 80, w: 720 }, 0, { left: 432, right: 1260, top: 0, bottom: 800 }, lim, { pad: 72, minK: READABLE_K });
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
  assert.deepEqual(boundsOf([{ x: 10, y: 100, w: 50, h: 20 }, { x: 0, y: 300, w: 40, h: 30 }]), { x: 0, y: 100, w: 60, h: 230 });
  assert.equal(boundsOf([]), null);
});

test('chainView: a short chain at the column zoom, centred; a long chain fits down to the readable zoom; a very long chain keeps the readable zoom around the first unit', () => {
  const lim = { min: 0.05, max: 2.5 };
  const col = { x: 80, w: 720 };
  const space = { left: 432, right: 1260, top: 0, bottom: 840 };
  const kCol = (828 - 144) / 720;
  // 短的鏈：和移到單位一樣的縮放，鏈在高度中間
  const short = { x: 80, y: 1000, w: 700, h: 300 };
  const a = chainView(short, { x: 80, y: 1000, w: 600, h: 38 }, col, space, lim);
  assert.ok(Math.abs(a.k - kCol) < 1e-9);
  assert.ok(Math.abs((1000 + 150) * a.k + a.y - 420) < 1e-6);
  // 比一個畫面長：縮小到整條鏈放進來（上下各留 32）
  const long = { x: 80, y: 1000, w: 700, h: 1100 };
  const b = chainView(long, { x: 80, y: 1000, w: 600, h: 38 }, col, space, lim);
  assert.ok(Math.abs(b.k - 776 / 1100) < 1e-9);
  assert.ok(b.k >= READABLE_K);
  assert.ok(1000 * b.k + b.y >= 32 - 1e-6 && 2100 * b.k + b.y <= 840 - 32 + 1e-6, 'the whole chain is in view');
  assert.ok(Math.abs(80 * b.k + b.x + (720 * b.k) / 2 - (432 + 1260) / 2) < 1e-6, 'the column is centred');
  // 很長：停在看得清楚的縮放，第一句在畫面裡，不移到鏈的上面太多
  const huge = { x: 80, y: 1000, w: 700, h: 6000 };
  const first = { x: 80, y: 1000, w: 600, h: 38 };
  const c = chainView(huge, first, col, space, lim);
  assert.equal(c.k, READABLE_K);
  const top = 1000 * c.k + c.y;
  assert.ok(top >= 0 && top + 38 * c.k <= 840, 'the first unit is in view');
  assert.ok(Math.abs(top - 32) < 1e-6, 'the view starts at the top of the chain, not above it');
  // 選了中間的一句：那一句在高度中間
  const mid = chainView(huge, { x: 80, y: 4000, w: 600, h: 38 }, col, space, lim);
  assert.ok(Math.abs(4019 * mid.k + mid.y - 420) < 1e-6);
  // 手機：抽屜蓋住下面，空白只有 380 高；縮放不小於看得清楚的縮放
  const phone = chainView({ x: 48, y: 500, w: 400, h: 1400 }, { x: 48, y: 500, w: 400, h: 38 }, { x: 48, w: 400 }, { left: 0, right: 390, top: 0, bottom: 380 }, lim, { pad: 40 });
  assert.equal(phone.k, READABLE_K);
  assert.ok(500 * phone.k + phone.y >= 0 && 538 * phone.k + phone.y <= 380);
});

test('edgePath: the line bends left of the column, more for a long line, never more than maxBend', () => {
  const short = edgePath(66, 100, 140);
  assert.ok(short.d.startsWith('M 66 100 C'));
  assert.ok(short.d.endsWith(', 66 140'));
  const long = edgePath(66, 100, 5100);
  const phone = edgePath(66, 100, 5100, 44);
  const leftOf = (d: string) => Number(d.split(' ')[4].replace(',', ''));
  assert.ok(leftOf(long.d) < leftOf(short.d));
  assert.equal(leftOf(long.d), 66 - 178);
  assert.equal(leftOf(phone.d), 66 - 44);
  assert.deepEqual(phone.mid, { x: 66 - 33, y: 2600 });
});

test('placeCard: right below the pointer; flips above near the bottom and left near the right edge; stays in the window; avoids the selected unit', () => {
  const vp = { w: 1440, h: 900 };
  const size = { w: 360, h: 300 };
  assert.deepEqual(placeCard({ x: 100, y: 100 }, size, vp), { left: 118, top: 118 });
  assert.deepEqual(placeCard({ x: 100, y: 800 }, size, vp), { left: 118, top: 800 - 18 - 300 }, 'above near the bottom');
  assert.deepEqual(placeCard({ x: 1300, y: 100 }, size, vp), { left: 1300 - 18 - 360, top: 118 }, 'left near the right edge');
  assert.deepEqual(placeCard({ x: 1300, y: 800 }, size, vp), { left: 1300 - 18 - 360, top: 800 - 18 - 300 });
  // 比視窗還高：貼著上面
  assert.equal(placeCard({ x: 100, y: 400 }, { w: 360, h: 1000 }, vp).top, 8);
  // 指標在中間、上下都放不完：推回視窗裡
  const p = placeCard({ x: 100, y: 450 }, { w: 360, h: 600 }, vp);
  assert.ok(p.top >= 8 && p.top + 600 <= 892);
  // 右下會蓋到選了的單位：換到右上；不會蓋到就留在右下
  assert.deepEqual(placeCard({ x: 100, y: 360 }, size, vp, { avoid: [{ x: 100, y: 380, w: 600, h: 40 }] }), { left: 118, top: 42 });
  assert.deepEqual(placeCard({ x: 100, y: 500 }, size, vp, { avoid: [{ x: 100, y: 130, w: 600, h: 40 }] }), { left: 118, top: 518 });
  // 怎麼放都會蓋到一點：挑蓋得最少的，還是在視窗裡
  const q = placeCard({ x: 100, y: 120 }, size, vp, { avoid: [{ x: 100, y: 150, w: 600, h: 40 }] });
  assert.deepEqual(q, { left: 8, top: 138 });
  // 手機：卡片幾乎和畫面一樣寬，左右都留 8
  const ph = placeCard({ x: 200, y: 100 }, { w: 374, h: 300 }, { w: 390, h: 844 });
  assert.equal(ph.left, 8);
});

test('unitCard: the classification of the model with its confidences, and the values the user changed', () => {
  const l = { id: 'u1', function: 'attack', functionConfidence: 0.92, functionProbs: {}, topic: 'policy', topicConfidence: 0.81, target: 'c2', targetConfidence: 0.7, defenseType: 'none', defenseConfidence: 0.9 };
  const labels = new Map([['u1', l]]);
  const none = new Map();
  assert.equal(unitCard('mod', { labels, overrides: none, edits: none }), null); // 沒有分類（主持人）
  assert.deepEqual(unitCard('u1', { labels, overrides: none, edits: none }), {
    fn: { value: 'attack', model: 'attack', conf: 0.92, changed: false },
    topic: { value: 'policy', model: 'policy', conf: 0.81, changed: false },
  });
  const c = unitCard('u1', { labels, overrides: new Map([['u1', 'defense']]), edits: new Map([['u1', { topic: 'character' }]]) })!;
  assert.deepEqual(c.fn, { value: 'defense', model: 'attack', conf: 0.92, changed: true });
  assert.deepEqual(c.topic, { value: 'character', model: 'policy', conf: 0.81, changed: true });
  // 改回和模型一樣：不算改過
  assert.equal(unitCard('u1', { labels, overrides: new Map([['u1', 'attack']]), edits: none })!.fn.changed, false);
});

test('unitCard: a field that the recheck model changed shows the answer of Jev; the same answer shows nothing', () => {
  const l = { id: 'u1', function: 'attack', functionConfidence: 0.42, functionProbs: {}, topic: 'policy', topicConfidence: 0.81, target: 'c2', targetConfidence: 0.7, defenseType: 'none', defenseConfidence: 0.9, recheck: { function: 'defense', topic: 'policy' } };
  const c = unitCard('u1', { labels: new Map([['u1', l]]), overrides: new Map(), edits: new Map() })!;
  assert.deepEqual(c.fn, { value: 'attack', model: 'attack', conf: 0.42, changed: false, jev: 'defense' });
  assert.equal(c.topic.jev, undefined);
});

test('graph layout: a unit is one layer below the units above it; two children are side by side under their parent; a layer is as high as its highest box', () => {
  const chain = { ids: ['a', 'b', 'c'], edges: [{ from: 'a', to: 'b', kind: 'reply' as const, spans: [] }, { from: 'a', to: 'c', kind: 'reply' as const, spans: [] }], layer: { a: 0, b: 1, c: 1 } };
  const g = layoutGraph(chain, new Map([['a', 60], ['c', 90]]), { w: 100, gapX: 20, gapY: 50, minH: 40 });
  assert.deepEqual(Object.fromEntries(g.boxes), {
    a: { x: 60, y: 0, w: 100, h: 60 }, // 在兩個回應的正中間
    b: { x: 0, y: 110, w: 100, h: 40 }, // 還沒量到高度：minH
    c: { x: 120, y: 110, w: 100, h: 90 },
  });
  assert.deepEqual(g.size, { w: 220, h: 200 });
});

test('graph layout: a unit with two parents is below the middle of them; one unit alone; an empty chain', () => {
  const edges = [{ from: 'a', to: 'c', kind: 'reply' as const, spans: [] }, { from: 'b', to: 'c', kind: 'reply' as const, spans: [] }];
  const g = layoutGraph({ ids: ['a', 'b', 'c'], edges, layer: { a: 0, b: 0, c: 1 } }, new Map(), { w: 100, gapX: 20, gapY: 50, minH: 40 });
  assert.deepEqual([...g.boxes].map(([id, b]) => [id, b.x, b.y]), [['a', 0, 0], ['b', 120, 0], ['c', 60, 90]]);
  assert.deepEqual(g.size, { w: 220, h: 130 });
  // 鋪陳接在它的單位上面：一直線
  const line = layoutGraph({ ids: ['x', 'y', 'z'], edges: [{ from: 'x', to: 'y', kind: 'setup', spans: [] }, { from: 'y', to: 'z', kind: 'reply', spans: [] }], layer: { x: 0, y: 1, z: 2 } }, new Map());
  assert.deepEqual([...line.boxes.values()].map((b) => [b.x, b.y]), [[0, 0], [0, 144], [0, 288]]); // 預設：寬 340、最小高度 80、上下相隔 64
  assert.deepEqual(line.size, { w: 340, h: 368 });
  const one = layoutGraph({ ids: ['q'], edges: [], layer: { q: 0 } }, new Map([['q', 120]]));
  assert.deepEqual([one.boxes.get('q'), one.size], [{ x: 0, y: 0, w: 340, h: 120 }, { w: 340, h: 120 }]);
  const none = layoutGraph({ ids: [], edges: [], layer: {} }, new Map());
  assert.deepEqual([none.boxes.size, none.size], [0, { w: 340, h: 0 }]);
});

test('graph layout: boxes of one layer never overlap, also with crossing links', () => {
  const ids = ['q1', 'q2', 'a', 'b', 'c', 'd'];
  const mk = (from: string, to: string) => ({ from, to, kind: 'reply' as const, spans: [] });
  const g = layoutGraph({ ids, edges: [mk('q1', 'a'), mk('q1', 'b'), mk('q2', 'b'), mk('q2', 'c'), mk('q1', 'd'), mk('q2', 'd')], layer: { q1: 0, q2: 0, a: 1, b: 1, c: 1, d: 1 } }, new Map(), { w: 100, gapX: 20 });
  for (const layer of [['q1', 'q2'], ['a', 'b', 'c', 'd']]) {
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
  assert.match(graphPath({ x: 0, y: 0, w: 100, h: 40 }, { x: 0, y: 50, w: 100, h: 40 }).d, /^M 50 40 C 50 64, 50 26, 50 50$/); // 很近：彎度至少 24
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

test('marked spans: the text in pieces, marked or not; spans can overlap, be out of order or reach outside the text', () => {
  assert.deepEqual(markSpans('一二三四五六', [[4, 9], [1, 2], [1, 3], [3, 3], [-2, 0]]), [
    { text: '一', on: false },
    { text: '二三', on: true },
    { text: '四', on: false },
    { text: '五六', on: true },
  ]);
  assert.deepEqual(markSpans('一二三', [[0, 2], [2, 3]]), [{ text: '一二三', on: true }]); // 相連的併成一段
  assert.deepEqual(markSpans('一二三', [[0, 1]]), [{ text: '一', on: true }, { text: '二三', on: false }]);
  assert.deepEqual(markSpans('一二三', []), [{ text: '一二三', on: false }]);
  assert.deepEqual(markSpans('', [[0, 5]]), [{ text: '', on: false }]);
});

const rp = (from: string, to: string, spans: [number, number][] = [], via?: true) => ({ from, to, kind: 'reply' as const, spans, ...(via ? { via } : {}) });
const su = (from: string, to: string) => ({ from, to, kind: 'setup' as const, spans: [] as [number, number][] });
const turns = (m: Record<string, number>) => (id: string) => m[id];

test('stack graph: units of one turn that reply to the same units are one stack; the lines between two stacks are one edge with every link', () => {
  // q（第 0 輪）；a1、a2（第 1 輪）都回應 q；f（第 2 輪）回應 a1；b（第 3 輪）回應 f 和 q
  const edges = [rp('q', 'a1', [[0, 3]]), rp('q', 'a2'), rp('a1', 'f'), rp('f', 'b'), rp('q', 'b', [[3, 6]])];
  const g = stackGraph({ ids: ['q', 'a1', 'a2', 'f', 'b'], edges }, turns({ q: 0, a1: 1, a2: 1, f: 2, b: 3 }));
  assert.deepEqual(g.stacks, [{ id: 'q', ids: ['q'] }, { id: 'a1', ids: ['a1', 'a2'] }, { id: 'f', ids: ['f'] }, { id: 'b', ids: ['b'] }]);
  assert.deepEqual([...g.stackOf], [['q', 'q'], ['a1', 'a1'], ['a2', 'a1'], ['f', 'f'], ['b', 'b']]);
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
  const g = stackGraph({ ids: ['p', 'q1', 'q2', 'a', 'b', 'e', 'c', 'd'], edges: [rp('q1', 'a'), rp('q1', 'b'), rp('q2', 'b'), rp('p', 'e'), rp('q1', 'c')] }, turns({ p: -1, q1: 0, q2: 0, a: 1, b: 1, e: 1, c: 3, d: 3 }));
  assert.deepEqual(g.stacks.map((s) => s.ids), [['p'], ['q1', 'q2'], ['a', 'b'], ['e'], ['c'], ['d']]);
  assert.deepEqual(g.edges.map((e) => [e.from, e.to, e.links.length]), [['q1', 'a', 3], ['p', 'e', 1], ['q1', 'c', 1]]);
  assert.deepEqual(g.layer, { p: 0, q1: 0, a: 1, e: 1, c: 1, d: 0 });
});

test('stack graph: a lead-in is in the stack of its unit when both are in one turn, with no line; a lead-in of another turn keeps its dashed line', () => {
  // 同一輪：l 為 q 鋪陳，r 回應 q
  const same = stackGraph({ ids: ['l', 'q', 'r'], edges: [rp('q', 'r'), su('l', 'q')] }, turns({ l: 0, q: 0, r: 1 }));
  assert.deepEqual(same.stacks, [{ id: 'l', ids: ['l', 'q'] }, { id: 'r', ids: ['r'] }]);
  assert.deepEqual(same.edges, [{ from: 'l', to: 'r', kind: 'reply', via: false, links: [rp('q', 'r')] }]);
  assert.deepEqual(same.layer, { l: 0, r: 1 });
  // l 回應了 x，所以和 q 不是一疊：鋪陳的線留著
  const apart = stackGraph({ ids: ['x', 'l', 'q', 'r'], edges: [rp('x', 'l'), rp('q', 'r'), su('l', 'q')] }, turns({ x: 0, l: 1, q: 1, r: 2 }));
  assert.deepEqual(apart.stacks.map((s) => s.ids), [['x'], ['l'], ['q'], ['r']]);
  assert.deepEqual(apart.edges.map((e) => [e.from, e.to, e.kind]), [['x', 'l', 'reply'], ['q', 'r', 'reply'], ['l', 'q', 'setup']]);
  assert.deepEqual(apart.layer, { x: 0, l: 1, q: 2, r: 3 });
});

test('stack graph: a joined edge is a reply edge when one of its links is a reply, and indirect only when all its links are', () => {
  // a1、a2 一疊（都回應 q）；b1、b2 一疊（都回應 a1）；a2 也為 b1 鋪陳：a 疊到 b 疊的線有回應也有鋪陳
  const mixed = stackGraph({ ids: ['q', 'a1', 'a2', 'b1', 'b2'], edges: [rp('q', 'a1'), rp('q', 'a2'), su('a2', 'b1'), rp('a1', 'b1'), rp('a1', 'b2', [], true)] }, turns({ q: 0, a1: 1, a2: 1, b1: 2, b2: 2 }));
  assert.deepEqual(mixed.edges.map((e) => [e.from, e.to, e.kind, e.via, e.links.length]), [['q', 'a1', 'reply', false, 2], ['a1', 'b1', 'reply', false, 3]]);
  const via = stackGraph({ ids: ['q', 'a', 'b'], edges: [rp('q', 'a', [], true), rp('q', 'b', [], true)] }, turns({ q: 0, a: 1, b: 1 }));
  assert.deepEqual(via.edges.map((e) => [e.from, e.to, e.via, e.links.length]), [['q', 'a', true, 2]]);
});

test('stack graph: a top stack is one layer above its nearest lower stack; edges to units outside the chain do not count', () => {
  // q → a → f → b；late（最上層）只接到 b：放在 b 的上一層，不是第 0 層
  const g = stackGraph({ ids: ['q', 'a', 'f', 'late', 'b'], edges: [rp('q', 'a'), rp('a', 'f'), rp('f', 'b'), rp('late', 'b'), rp('gone', 'a'), rp('b', 'gone')] }, turns({ q: 0, a: 1, f: 2, late: 2, b: 3 }));
  assert.deepEqual(g.stacks.map((s) => s.ids), [['q'], ['a'], ['f'], ['late'], ['b']]);
  assert.deepEqual(g.edges.map((e) => [e.from, e.to]), [['q', 'a'], ['a', 'f'], ['f', 'b'], ['late', 'b']]);
  assert.deepEqual(g.layer, { q: 0, a: 1, f: 2, late: 2, b: 3 });
  const empty = stackGraph({ ids: [], edges: [] }, () => 0);
  assert.deepEqual([empty.stacks, empty.edges, empty.layer, empty.stackOf.size], [[], [], {}, 0]);
});

test('layoutGraph：沒有線連在一起的幾群各排各的，由上到下放', () => {
  const mk = (from: string, to: string) => ({ from, to, kind: 'reply' as const, spans: [] });
  const g = layoutGraph({ ids: ['a', 'b', 'x', 'y'], edges: [mk('a', 'b'), mk('x', 'y')], layer: { a: 0, b: 1, x: 0, y: 1 } }, new Map([['a', 300]]), { w: 100, gapX: 20, gapY: 50, minH: 40 });
  // 第二群在第一群下面，不是旁邊：很高的 a 不會把 x 到 y 的線拉長
  assert.equal(g.boxes.get('x')!.y, g.boxes.get('b')!.y + 40 + 50);
  assert.equal(g.boxes.get('y')!.y - (g.boxes.get('x')!.y + 40), 50);
  assert.equal(g.boxes.get('x')!.x, 0);
  assert.equal(g.size.w, 100);
  assert.equal(g.size.h, 300 + 50 + 40 + 50 + 40 + 50 + 40);
});

test('layoutGraph、graphPath：跨過一層的線在中間那一層有自己的位置，不穿過方塊', () => {
  const mk = (from: string, to: string) => ({ from, to, kind: 'reply' as const, spans: [] });
  const g = layoutGraph({ ids: ['q', 'a', 'b'], edges: [mk('q', 'a'), mk('a', 'b'), mk('q', 'b')], layer: { q: 0, a: 1, b: 2 } }, new Map(), { w: 100, gapX: 20, gapY: 50, minH: 40 });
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
  assert.match(graphPath({ x: 0, y: 0, w: 100, h: 40 }, { x: 200, y: 150, w: 100, h: 40 }, 32, { floor: 100 }).d, /^M 50 40 L 50 100 C /);
});
