// 探索頁的純函式：段落、正在播的單位、回應的連线、浮動卡片的位置
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { edgePath, paragraphs, placeCard, unitAt } from '#lib/web/explore/utils/explore-layout.ts';
import type { Sentence } from '#lib/definition/type/unit.ts';

const u = (idx: number, speaker: string, text: string, cue = idx): Sentence => ({
  id: `s${idx}`,
  idx,
  speaker,
  start: idx * 10,
  end: idx * 10 + 9,
  text,
  cue,
});

test('paragraphs: one per run of a speaker, a new one with a heading where the section changes', () => {
  const units = [
    u(0, 'mod', '歡迎'),
    u(1, 'c1', '我是一號'),
    u(2, 'c1', '我的政見'),
    u(3, 'c1', '請問二號？'),
    u(4, 'c2', '我回答'),
    u(5, 'mod', '下一題'),
  ];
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
    ],
  );
  assert.equal(ps[1].start, 10);
  assert.ok(
    paragraphs(units, null).every((p) => !p.heading),
    'no sections, no headings',
  );
  assert.equal(paragraphs(units, null).length, 4);
});

test('unitAt: the last unit that started; between two units the earlier one; null before the first', () => {
  const us = [
    { id: 'a', start: 10, end: 12 },
    { id: 'b', start: 15, end: 20 },
    { id: 'c', start: 20, end: 30 },
  ];
  assert.equal(unitAt(us, 5), null);
  assert.equal(unitAt(us, 10)?.id, 'a');
  assert.equal(unitAt(us, 11)?.id, 'a');
  assert.equal(unitAt(us, 13)?.id, 'a'); // 兩個單位中間
  assert.equal(unitAt(us, 20)?.id, 'c');
  assert.equal(unitAt(us, 999)?.id, 'c');
  assert.equal(unitAt([], 3), null);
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
  assert.deepEqual(
    placeCard({ x: 100, y: 800 }, size, vp),
    { left: 118, top: 800 - 18 - 300 },
    'above near the bottom',
  );
  assert.deepEqual(
    placeCard({ x: 1300, y: 100 }, size, vp),
    { left: 1300 - 18 - 360, top: 118 },
    'left near the right edge',
  );
  assert.deepEqual(placeCard({ x: 1300, y: 800 }, size, vp), { left: 1300 - 18 - 360, top: 800 - 18 - 300 });
  // 比視窗還高：貼著上面
  assert.equal(placeCard({ x: 100, y: 400 }, { w: 360, h: 1000 }, vp).top, 8);
  // 指標在中間、上下都放不完：推回視窗裡
  const p = placeCard({ x: 100, y: 450 }, { w: 360, h: 600 }, vp);
  assert.ok(p.top >= 8 && p.top + 600 <= 892);
  // 右下會蓋到選了的單位：換到右上；不會蓋到就留在右下
  assert.deepEqual(placeCard({ x: 100, y: 360 }, size, vp, { avoid: [{ x: 100, y: 380, w: 600, h: 40 }] }), {
    left: 118,
    top: 42,
  });
  assert.deepEqual(placeCard({ x: 100, y: 500 }, size, vp, { avoid: [{ x: 100, y: 130, w: 600, h: 40 }] }), {
    left: 118,
    top: 518,
  });
  // 怎麼放都會蓋到一點：挑蓋得最少的，還是在視窗裡
  const q = placeCard({ x: 100, y: 120 }, size, vp, { avoid: [{ x: 100, y: 150, w: 600, h: 40 }] });
  assert.deepEqual(q, { left: 8, top: 138 });
  // 手機：卡片幾乎和畫面一樣寬，左右都留 8
  const ph = placeCard({ x: 200, y: 100 }, { w: 374, h: 300 }, { w: 390, h: 844 });
  assert.equal(ph.left, 8);
});
