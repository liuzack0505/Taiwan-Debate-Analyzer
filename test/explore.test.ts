// 探索頁的純函式：段落、回應鏈的清單、連線的說明、畫布的縮放
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildChains, judgmentKey, pointChains } from '../src/lib/shared/exchanges.ts';
import { between, boundsOf, centerColumn, centerOn, chainRows, chainTree, chainView, edgeDetail, edgePath, firstView, fitView, isPhone, paragraphs, placeCard, preview, READABLE_K, unitAt, unitCard, movedOutOf, zoomAt } from '../src/lib/shared/explore.ts';
import { effJudgment } from '../src/lib/shared/label-edits.ts';
import type { Sentence } from '../src/lib/shared/types.ts';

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

test('chain rows: first unit, size and the verdicts of the judged units of the chain, with the user edit', () => {
  const units = [u(0, 'c1', '請問你知道斯文裡二期整合了幾年？'), u(1, 'c2', '謝謝'), u(2, 'c1', '你的回答有搭嗎'), u(3, 'c2', '有'), u(4, 'c1', '另一題？'), u(5, 'c2', '回答')];
  const parent: Record<string, string> = { s1: 's0', s2: 's1', s3: 's0', s5: 's4' }; // s0 有兩個回應：分岔
  const { chains } = buildChains(units, (id) => parent[id]);
  const byId = new Map(units.map((x) => [x.id, x]));
  const judgments = new Map([[judgmentKey('s0', 'c2'), { answered: 'none', nonReply: 'deflect' }]]);
  const edits = new Map([[judgmentKey('s0', 'c2'), { answered: 'reply' }]]);
  const rows = chainRows(chains, byId, [...judgments.keys()], (k) => effJudgment(k, judgments, edits));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { id: 's0', title: '請問你知道斯文裡二期整合了幾年？', start: 0, speaker: 'c1', preview: '請問你知道斯文裡二期整合了幾年？', size: 4, verdicts: [{ key: 's0:c2', question: 's0', cand: 'c2', answered: 'reply' }] });
  assert.deepEqual(rows[1].verdicts, []);
  // 鏈裡後面的問題（追問）的判斷也算進這條鏈
  const more = chainRows(chains, byId, ['s0:c2', 's2:c2'], (k) => (k === 's2:c2' ? { answered: 'implicit', nonReply: null } : effJudgment(k, judgments, edits)));
  assert.deepEqual(more[0].verdicts.map((v) => [v.key, v.answered]), [['s0:c2', 'reply'], ['s2:c2', 'implicit']]);
});

test('chain tree: children under their parent in time order, roles from the link kind, verdicts on the first answer row', () => {
  // s0 問（c1）→ s1 答（c2）→ s2 追問（c1）→ s4 答（c2）；s0 → s3 答（c2，第二個回答單位）；s0 → s5 反駁（c3）
  const units = [u(0, 'c1', '請問？'), u(1, 'c2', '答一'), u(2, 'c1', '你沒有回答？'), u(3, 'c2', '答二'), u(4, 'c2', '再答'), u(5, 'c3', '我反對')];
  const parent: Record<string, string> = { s1: 's0', s2: 's1', s3: 's0', s4: 's2', s5: 's0' };
  const { chains } = buildChains(units, (id) => parent[id]);
  const byId = new Map(units.map((x) => [x.id, x]));
  const kinds: Record<string, 'answer' | 'follow_up' | 'rebut'> = { s1: 'answer', s2: 'follow_up', s3: 'answer', s4: 'answer', s5: 'rebut' };
  const verdicts: Record<string, { answered: string; nonReply: null }> = { 's0:c2': { answered: 'none', nonReply: null }, 's0:c3': { answered: 'reply', nonReply: null }, 's2:c2': { answered: 'implicit', nonReply: null } };
  const tree = chainTree(chains[0], byId, {
    isQuestion: (id) => ['s0', 's2'].includes(id),
    linkKind: (child) => kinds[child],
    edited: (id) => id === 's3',
    judgmentKeys: Object.keys(verdicts),
    judgmentOf: (k) => verdicts[k] ?? null,
  });
  assert.deepEqual(
    tree.map((r) => [r.id, r.depth, r.role, r.parent]),
    [
      ['s0', 0, 'question', null],
      ['s1', 1, 'answer', 's0'],
      ['s2', 2, 'follow_up', 's1'],
      ['s4', 3, 'answer', 's2'],
      ['s3', 1, 'answer', 's0'],
      ['s5', 1, 'rebut', 's0'],
    ]
  );
  const at = Object.fromEntries(tree.map((r) => [r.id, r.verdicts.map((v) => `${v.key}=${v.answered}`)]));
  assert.deepEqual(at.s1, ['s0:c2=none'], 'on the first answer row of c2, not on s3');
  assert.deepEqual(at.s3, []);
  assert.deepEqual(at.s5, ['s0:c3=reply'], 'a rebut row of c3 is still the first row of c3 under the question');
  assert.deepEqual(at.s4, ['s2:c2=implicit']);
  assert.deepEqual(at.s0, []);
  assert.deepEqual(tree.map((r) => r.edited), [false, false, false, false, true, false]);

  // 根不是問題：「發言」；被判斷的候選人沒有回答單位：判斷放在問題那一列
  const t2 = chainTree(chains[0], byId, { isQuestion: () => false, linkKind: (c) => kinds[c], edited: () => false, judgmentKeys: ['s0:c9'], judgmentOf: () => ({ answered: 'none', nonReply: null }) });
  assert.equal(t2[0].role, 'start');
  assert.deepEqual(t2[0].verdicts.map((v) => v.cand), ['c9']);
});

test('a point as a chain: the title in the row, every unit with no parent in the point is a root, verdicts as before', () => {
  // 討論點有 s0 問、s1 答（連到 s0）、s3（連到不在討論點的 s2）、s5（沒有連結）
  const units = [u(0, 'c1', '請問午餐？'), u(1, 'c2', '午餐的回答'), u(2, 'c1', '別的事'), u(3, 'c2', '再談午餐'), u(4, 'c1', '無關'), u(5, 'c1', '午餐的結論')];
  const parent: Record<string, string> = { s1: 's0', s3: 's2' };
  const [chain] = pointChains([{ id: 'p1', title: '營養午餐', units: ['s0', 's1', 's3', 's5'] }], (id) => parent[id]);
  const byId = new Map(units.map((x) => [x.id, x]));
  const judgmentOf = () => ({ answered: 'reply', nonReply: null });
  const [row] = chainRows([chain], byId, ['s0:c2'], judgmentOf);
  assert.deepEqual([row.id, row.title, row.start, row.speaker, row.size], ['p1', '營養午餐', 0, 'c1', 4]);
  const tree = chainTree(chain, byId, { isQuestion: (id) => id === 's0', linkKind: () => 'answer', edited: (id) => id === 's5', judgmentKeys: ['s0:c2'], judgmentOf });
  assert.deepEqual(tree.map((r) => [r.id, r.depth, r.role]), [['s0', 0, 'question'], ['s1', 1, 'answer'], ['s3', 0, 'start'], ['s5', 0, 'start']]);
  assert.deepEqual(tree.map((r) => r.verdicts.length), [0, 1, 0, 0], 'the verdict is on the first answer row of the candidate');
  assert.equal(tree[3].edited, true, 'a root can be marked as changed (the user said it is not a reply)');
});

test('moved out: the units the model put in a point and that are not in it now, in time order', () => {
  const units = [u(0, 'c1', '甲'), u(1, 'c2', '乙'), u(2, 'c2', '丙'), u(3, 'c2', '丁')];
  assert.deepEqual(movedOutOf(['s0', 's1', 's3'], ['s0', 's2'], units).map((x) => x.id), ['s1', 's3']);
  assert.deepEqual(movedOutOf(['s0'], ['s0', 's2'], units), []);
});

test('edge detail: answer verdict for the replying candidate, follow-up, link kind and user edit', () => {
  const q = u(0, 'c1', '請問？');
  const a = u(1, 'c2', '我不回答');
  const f = u(2, 'c1', '你沒有回答');
  const judgments = new Map([[judgmentKey('s0', 'c2'), { answered: 'none', nonReply: 'deflect' }]]);
  const opts = {
    judgmentOf: (k: string) => effJudgment(k, judgments, null),
    followUpOf: (id: string) => (id === 's2' ? 'challenges' : null),
    linkKind: (child: string) => (child === 's1' ? ('answer' as const) : ('follow_up' as const)),
    edited: (id: string) => id === 's2',
  };
  assert.deepEqual(edgeDetail(a, q, opts), { child: 's1', parent: 's0', edited: false, kind: 'answer', answered: 'none', nonReply: 'deflect' });
  assert.deepEqual(edgeDetail(f, a, opts), { child: 's2', parent: 's1', edited: true, kind: 'follow_up', followUp: 'challenges' });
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
