// 回合和連結的種類（規則，shared/exchanges.ts），和模擬的回應連結（mock.ts）
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { debateTurns, exchangeView, isQuestion, type Section } from '../src/lib/shared/exchanges.ts';
import { mockHostAct, mockLinks } from '../src/lib/server/mock.ts';
import type { Sentence } from '../src/lib/shared/types.ts';

// 一個單位一個 cue；q 是問題（候選人：言語行為，主持人：作用），a 是攻擊
type Spec = [speaker: string, kind?: 'q' | 'a'];
function debate(parts: { kind: Section['kind']; units: Spec[] }[], parentMap: Record<string, string> = {}) {
  const units: Sentence[] = [];
  const sections: Section[] = [];
  const marks = new Map<string, 'q' | 'a'>();
  for (const part of parts) {
    const from = units.length;
    for (const [speaker, k] of part.units) {
      const idx = units.length;
      units.push({ id: `s${idx}`, idx, speaker, start: idx, end: idx + 1, text: `單位${idx}`, cue: idx });
      if (k) marks.set(`s${idx}`, k);
    }
    sections.push({ from, to: units.length - 1, kind: part.kind });
  }
  const view = exchangeView(units, sections, {
    speechActOf: (id) => (marks.get(id) === 'q' ? 'question' : 'assertion'),
    hostActOf: (id) => (marks.get(id) === 'q' ? 'question' : 'procedural'),
    isAttack: (id) => marks.get(id) === 'a',
    parentOf: (id) => parentMap[id] ?? null,
  });
  return { units, sections, view };
}

test('rounds: a new round when the same candidate speaks twice or after four turns; turns 1 and 3 are the asker’s', () => {
  // A, B, A, B, 主持人, B, A, 主持人, A（每輪一個單位；主持人的輪次不算）
  const { view } = debate([{ kind: 'cross', units: [['c1'], ['c2'], ['c1'], ['c2'], ['mod'], ['c2'], ['c1'], ['mod'], ['c1']] }]);
  assert.deepEqual(view.turns.map((t) => [t.speaker, t.round, t.pos, t.asking]), [
    ['c1', 0, 0, true],
    ['c2', 0, 1, false],
    ['c1', 0, 2, true],
    ['c2', 0, 3, false],
    ['mod', null, null, false],
    ['c2', 1, 0, true], // 同一位連續兩輪
    ['c1', 1, 1, false],
    ['mod', null, null, false],
    ['c1', 2, 0, true], // 同一位連續兩輪（中間是主持人）
  ]);
});

test('in a round, the answerer linking to the asker’s question or attack is an answer; the asker linking to the reply is a follow-up', () => {
  // s0 c1 問、s1 c1 攻擊；s2 s3 c2 回答；s4 c1 追問
  const { view } = debate([{ kind: 'cross', units: [['c1', 'q'], ['c1', 'a'], ['c2'], ['c2'], ['c1']] }], { s2: 's0', s3: 's1', s4: 's3' });
  assert.equal(view.kindOf('s2'), 'answer');
  assert.equal(view.kindOf('s3'), 'answer'); // 提問輪次裡的攻擊也算
  assert.equal(view.kindOf('s4'), 'follow_up');
  assert.equal(view.followUpQuestion('s4'), 's0');
  assert.equal(view.kindOf('s0'), null); // 沒有上層
});

test('a rhetorical question inside an answer opens no reply window and is not judged', () => {
  // s0 c1 問；s1 c2 回答、s2 c2 反問；s3 c1 回應反問：還是追問（反問是 s0 的回答範圍的一部分），不是「回答」
  const { view } = debate([{ kind: 'cross', units: [['c1', 'q'], ['c2'], ['c2', 'q'], ['c1']] }], { s1: 's0', s2: 's0', s3: 's2' });
  assert.deepEqual(view.openers, ['s0']);
  assert.equal(view.kindOf('s3'), 'follow_up');
  assert.deepEqual(view.questionsToJudge(), ['s0']);
});

test('a follow-up only in the same round: the same link from the next round or the closing statement is a rebuttal', () => {
  // 第 1 回合 s0-s3（c1 問），第 2 回合 s4-s7（c2 問）；結論 s8
  const { view } = debate(
    [
      { kind: 'cross', units: [['c1', 'q'], ['c2'], ['c1'], ['c2'], ['c2', 'q'], ['c1'], ['c2'], ['c1']] },
      { kind: 'statement', units: [['c1']] },
    ],
    { s1: 's0', s2: 's1', s6: 's1', s8: 's1' }
  );
  assert.equal(view.kindOf('s2'), 'follow_up');
  assert.equal(view.kindOf('s6'), 'rebut'); // 第 2 回合的提問的人連到第 1 回合的回答
  assert.equal(view.kindOf('s8'), 'rebut'); // 結論
});

test('media questions: each candidate’s answer is an answer; a reply to the rival or to an earlier question is a rebuttal', () => {
  // s0 主持人問（第 1 題）；s1 c1 答；s2 c2 答、s3 c2 反駁 c1；s4 主持人第 2 題；s5 c1 回頭講第 1 題
  const { view } = debate([{ kind: 'question', units: [['mod', 'q'], ['c1'], ['c2'], ['c2'], ['mod', 'q'], ['c1']] }], { s1: 's0', s2: 's0', s3: 's1', s5: 's0' });
  assert.equal(view.kindOf('s1'), 'answer');
  assert.equal(view.kindOf('s2'), 'answer');
  assert.equal(view.kindOf('s3'), 'rebut');
  assert.equal(view.kindOf('s5'), 'rebut');
  assert.deepEqual(view.openers, ['s0', 's4']);
});

test('questions to judge: openers, and a question in a statement only when someone replies to it', () => {
  const { view } = debate([{ kind: 'statement', units: [['c1', 'q'], ['c1', 'q'], ['c2']] }], { s2: 's1' });
  assert.deepEqual(view.openers, []);
  assert.deepEqual(view.questionsToJudge(), ['s1']);
  assert.equal(view.kindOf('s2'), 'rebut');
});

test('a host unit is a question only when its act is question; skipped content is not a turn', () => {
  assert.equal(isQuestion({ id: 's0', speaker: 'mod' }, () => 'question', () => 'procedural'), false);
  assert.equal(isQuestion({ id: 's0', speaker: 'other' }, () => undefined, () => 'question'), true);
  assert.equal(isQuestion({ id: 's0', speaker: 'c1' }, () => 'question', () => undefined), true);
  const units = [
    { id: 's0', speaker: 'c1', cue: 0 },
    { id: 's1', speaker: 'trimmed', cue: 1 },
    { id: 's2', speaker: 'c1', cue: 2 },
  ];
  assert.deepEqual(debateTurns(units, null, () => false).map((t) => t.ids), [['s0', 's2']]);
});

test('the mock host act: a question, a request to tell, procedure and background', () => {
  assert.equal(mockHostAct('請問兩位會怎麼做？').act, 'question');
  assert.equal(mockHostAct('請兩位候選人告訴國人您的願景。').act, 'question');
  assert.equal(mockHostAct('接下來請沈伯洋候選人發言。').act, 'procedural');
  assert.equal(mockHostAct('臺北市的房價十年漲了一倍。').act, 'context');
});

test('mock links follow the structure: answers to the asker’s first question, follow-ups to the reply, media answers to the question', () => {
  const { view } = debate([
    { kind: 'statement', units: [['mod'], ['c1']] },
    { kind: 'cross', units: [['mod'], ['c1'], ['c1', 'q'], ['c2'], ['c2'], ['c1'], ['c2']] },
    { kind: 'question', units: [['mod', 'q'], ['c1'], ['c2']] },
  ]);
  // s0 主持人、s1 c1 申論；s2 主持人；s3 s4 c1 提問（s4 是問題）；s5 s6 c2 答；s7 c1 追問；s8 c2；s9 媒體問；s10 c1、s11 c2
  const links = new Map(mockLinks(view));
  assert.equal(links.get('s1'), null); // 申論
  assert.equal(links.get('s5'), 's4'); // 回答的人 → 提問輪次裡的第一個問題
  assert.equal(links.get('s6'), 's4');
  assert.equal(links.get('s7'), 's5'); // 提問的人第 3 輪 → 回答的第一個單位
  assert.equal(links.get('s3'), null); // 提問的人第 1 輪
  assert.equal(links.get('s8'), 's4'); // 第 4 輪也是回答的人
  assert.equal(links.get('s10'), 's9'); // 媒體提問
  assert.equal(links.get('s11'), 's9');
  assert.equal(links.size, 9); // 每個候選人的單位都有一筆
  // 申論裡的防禦：連到前面最近一句攻擊這位候選人的話
  const { view: v2 } = debate([{ kind: 'statement', units: [['c2', 'a'], ['mod'], ['c1'], ['c1']] }]);
  const l2 = new Map(mockLinks(v2, (id) => (id === 's0' ? { function: 'attack', target: 'c1' } : id === 's3' ? { function: 'defense', target: 'c2' } : { function: 'acclaim', target: 'none' })));
  assert.equal(l2.get('s3'), 's0');
  assert.equal(l2.get('s2'), null);
});
