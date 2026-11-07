// 探索頁的純函式：段落、回應鏈的清單、連線的說明、畫布的縮放
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildChains, judgmentKey } from '../src/lib/shared/exchanges.ts';
import { between, centerOn, chainRows, edgeDetail, fitView, paragraphs, preview, zoomAt } from '../src/lib/shared/explore.ts';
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

test('chain rows: first unit, size and the verdicts of a judged first unit, with the user edit', () => {
  const units = [u(0, 'c1', '請問你知道斯文裡二期整合了幾年？'), u(1, 'c2', '謝謝'), u(2, 'c1', '你的回答有搭嗎'), u(3, 'c2', '有'), u(4, 'c1', '另一題？'), u(5, 'c2', '回答')];
  const parent: Record<string, string> = { s1: 's0', s2: 's1', s3: 's0', s5: 's4' }; // s0 有兩個回應：分岔
  const { chains } = buildChains(units, (id) => parent[id]);
  const byId = new Map(units.map((x) => [x.id, x]));
  const judgments = new Map([[judgmentKey('s0', 'c2'), { answered: 'none', nonReply: 'deflect' }]]);
  const edits = new Map([[judgmentKey('s0', 'c2'), { answered: 'reply' }]]);
  const rows = chainRows(chains, byId, [...judgments.keys()], (k) => effJudgment(k, judgments, edits));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { id: 's0', start: 0, speaker: 'c1', preview: '請問你知道斯文裡二期整合了幾年？', size: 4, verdicts: [{ cand: 'c2', answered: 'reply' }] });
  assert.deepEqual(rows[1].verdicts, []);
});

test('edge detail: answer verdict for the replying candidate, follow-up, defense link and user edit', () => {
  const q = u(0, 'c1', '請問？');
  const a = u(1, 'c2', '我不回答');
  const f = u(2, 'c1', '你沒有回答');
  const judgments = new Map([[judgmentKey('s0', 'c2'), { answered: 'none', nonReply: 'deflect' }]]);
  const opts = {
    judgmentOf: (k: string) => effJudgment(k, judgments, null),
    followUpOf: (id: string) => (id === 's2' ? 'challenges' : null),
    links: new Map([['s1', 's0']]),
    edited: (id: string) => id === 's2',
  };
  assert.deepEqual(edgeDetail(a, q, opts), { child: 's1', parent: 's0', edited: false, defends: true, answered: 'none', nonReply: 'deflect' });
  assert.deepEqual(edgeDetail(f, a, opts), { child: 's2', parent: 's1', edited: true, defends: false, followUp: 'challenges' });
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
