// 2026 台北市長辯論（ETtoday 文字紀錄）的測試資料：整場辯論，包括主持人。
// 人工切好的單位要剛好蓋住整個發言；角色標記只拿來當「這一輪在回應哪一輪」的標準答案
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { claudeUnits, debate as fixture, handUnits, tvbs } from './helpers/debate.ts';

test('the fixture loads the whole debate in order, with the expected turn links of the cross-examination', () => {
  assert.ok(fixture.turns.every((t, i) => t.act && t.text.trim() && (i === 0 || t.row > fixture.turns[i - 1].row)));
  assert.deepEqual(
    fixture.turns.map((t) => t.section).filter((x, i, all) => x !== all[i - 1]),
    ['statement', 'cross', 'question', 'statement'],
  );
  assert.deepEqual(
    fixture.turns.filter((t) => ['申論', '結論'].includes(t.act)).map((t) => t.speaker),
    ['沈伯洋', '蔣萬安', '蔣萬安', '沈伯洋'],
  );
  const cross = fixture.turns.filter((t) => t.section === 'cross' && t.act !== '主持');
  assert.equal(cross.length, 32); // 兩位各 4 回合：提問、回答、追問、再答
  assert.ok(fixture.turns.some((t) => t.section === 'question' && t.act === '提問'));
  const byRow = new Map(fixture.turns.map((t) => [t.row, t]));
  for (const t of cross) {
    if (t.act === '提問') assert.equal(t.expectedParentRow, null);
    else assert.ok(byRow.get(t.expectedParentRow!)!.speaker !== t.speaker, `${t.label} 回應的是別人`);
  }
});

test('each hand split covers its turn exactly once, in order, with no empty unit', () => {
  const byRow = new Map(fixture.turns.map((t) => [String(t.row), t]));
  assert.equal(Object.keys(fixture.handSplit).length, 5);
  for (const row of Object.keys(fixture.handSplit)) {
    const units = handUnits(row);
    assert.equal(units.join(''), byRow.get(row)!.text, `turn ${row}`);
    assert.ok(units.every((u) => u.trim().length > 0));
  }
  // 有面向的單一提問是一個單位；分開的幾問各自一個單位
  assert.equal(handUnits(52).length, 2); // 問候＋一個有好幾個面向的問題
  assert.equal(handUnits(55).length, 4); // 四個可以分開回答的問題
});

test("Claude's split covers every turn exactly once, in order, cutting only after punctuation", () => {
  assert.deepEqual(Object.keys(fixture.claudeSplit).sort(), fixture.turns.map((t) => String(t.row)).sort());
  for (const t of fixture.turns) {
    const units = claudeUnits(t.row);
    assert.equal(units.join(''), t.text, `turn ${t.row}`);
    assert.ok(units.every((u) => u.trim().length > 0));
    assert.ok(
      units.slice(0, -1).every((u) => /[，。？！、；：]\n?$/.test(u)),
      `turn ${t.row} cuts after punctuation`,
    );
  }
});

test('the TVBS voice fixture loads: every segment is in its piece, in time order, and every ETtoday turn has a start', () => {
  assert.equal(tvbs.pieces.length, 64);
  assert.ok(tvbs.voices.length > 100);
  let last = -1;
  for (const v of tvbs.voices) {
    const p = tvbs.pieces[v.piece];
    assert.ok(p, `piece ${v.piece} in range`);
    assert.ok(
      v.start >= p.start - 0.01 && v.end <= p.end + 0.5 && v.end >= v.start,
      `segment ${v.start} inside piece ${v.piece}`,
    );
    assert.ok(v.start >= last - 0.01, 'in time order');
    assert.ok(Number.isInteger(v.voice) && v.text.trim());
    last = v.start;
  }
  assert.deepEqual(
    tvbs.turns.map((t) => t.row),
    fixture.turns.map((t) => t.row),
  );
  assert.ok(tvbs.turns.every((t) => t.start !== null));
});
