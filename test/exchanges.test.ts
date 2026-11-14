// 段落、回應鏈、一個問題的回答範圍、追問
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildChains, effPoints, pointChains, pointsOf, sortPointIds, defaultSections, exchangeView, kindAt, replyWindows, sectionAt, sectionsFromTurns, validateSections, fillKinds, sameSections } from '../src/lib/shared/exchanges.ts';
import type { Sentence } from '../src/lib/shared/types.ts';

let n = 0;
const u = (speaker: string, text = '一段話。'): Sentence => {
  const idx = n++;
  return { id: `s${idx}`, idx, speaker, start: idx * 10, end: idx * 10 + 9, text, cue: idx };
};
const parents = (m: Record<string, string>) => (id: string) => m[id];

test('question, answer, follow-up are one chain in time order', () => {
  n = 0;
  const units = [u('c1', '你知道原因嗎？'), u('c2', '原因是產權。'), u('c1', '你說的不對。')];
  const { chains, chainOf } = buildChains(units, parents({ s1: 's0', s2: 's1' }));
  assert.deepEqual(chains, [{ id: 's0', ids: ['s0', 's1', 's2'], parent: { s1: 's0', s2: 's1' } }]);
  assert.equal(chainOf.get('s2'), 's0');
});

test('one question with two answers branches; a lone question is no chain', () => {
  n = 0;
  const units = [u('mod', '請問兩位？'), u('c1'), u('c2'), u('mod', '沒有人回答的問題？')];
  const { chains, chainOf } = buildChains(units, parents({ s1: 's0', s2: 's0' }));
  assert.equal(chains.length, 1);
  assert.deepEqual(chains[0].ids, ['s0', 's1', 's2']);
  assert.equal(chainOf.has('s3'), false);
});

test('two questions in one turn each get their own chain', () => {
  n = 0;
  const units = [u('c1', '第一個問題？'), u('c1', '第二個問題？'), u('c2', '答第一個。'), u('c2', '答第二個。')];
  const { chains } = buildChains(units, parents({ s2: 's0', s3: 's1' }));
  assert.deepEqual(chains.map((c) => c.ids), [['s0', 's2'], ['s1', 's3']]);
});

test('a chain crosses sections: an attack in a statement answered much later', () => {
  n = 0;
  const units = [u('c1', '你的政策失敗。'), ...Array.from({ length: 30 }, () => u('c1')), u('c2', '我的政策沒有失敗。')];
  const { chains } = buildChains(units, parents({ s31: 's0' }));
  assert.deepEqual(chains[0].ids, ['s0', 's31']);
});

test('a parent that is later than its unit, or a loop, does not break the chains', () => {
  n = 0;
  const units = [u('c1'), u('c2')];
  assert.deepEqual(buildChains(units, parents({ s0: 's1', s1: 's0' })).chains.map((c) => c.ids), [['s0', 's1']]);
});

test('the reply window: the candidate’s first turn after the question, before the asker asks again', () => {
  n = 0;
  const units = [u('mod', '請問兩位怎麼做？'), u('mod', '請甲先回答。'), u('c1', '我會這樣做。'), u('c1', '還有這樣。'), u('mod', '請乙回答。'), u('c2', '先講別的。'), u('mod', '下一題？'), u('c1', '回到上一題。')];
  const w = replyWindows(units, ['s0'], ['c1', 'c2'], parents({ s7: 's0' }));
  assert.deepEqual(w, [
    { question: 's0', candidate: 'c1', units: ['s2', 's3', 's7'] }, // 第一輪，加上後來直接回應這題的單位
    { question: 's0', candidate: 'c2', units: ['s5'] }, // 主持人的串場話不會結束範圍
  ]);
});

test('a complete dodge still has a reply window (no link needed); the asker is never judged on their own question', () => {
  n = 0;
  const units = [u('c1', '你為什麼不出席？'), u('c2', '我來講我的政見。'), u('c1', '你沒有回答。')];
  const w = replyWindows(units, ['s0'], ['c1', 'c2'], parents({}));
  assert.deepEqual(w, [{ question: 's0', candidate: 'c2', units: ['s1'] }]);
});

test('in a cross-examination the asker may finish their turn; the window is the rival’s first turn after it', () => {
  n = 0;
  const units = [u('c1', '問題？'), u('c1', '補充一句。'), u('c2', '回答。'), u('c1', '你說錯了。'), u('c2', '再答。')];
  assert.deepEqual(replyWindows(units, ['s0'], ['c2'], parents({})), [{ question: 's0', candidate: 'c2', units: ['s2'] }]);
  // 主持人提問、甲回答前主持人說了別的話（不是問題）：範圍照樣是甲的第一輪
  n = 0;
  const host = [u('mod', '問題？'), u('c2', '插話。'), u('mod', '請甲回答。'), u('c1', '我的回答。')];
  assert.deepEqual(replyWindows(host, ['s0'], ['c1'], parents({})), [{ question: 's0', candidate: 'c1', units: ['s3'] }]);
  // 候選人提問、對方沒回答，提問的人又講了新的一輪：範圍結束，沒有回答
  n = 0;
  const gone = [u('c1', '問題？'), u('mod', '時間到。'), u('c1', '我再講一輪。'), u('c2', '很晚才講。')];
  assert.deepEqual(replyWindows(gone, ['s0'], ['c2'], parents({})), []);
});

test('follow-ups are the asker’s units in the same cross-examination round that reply to an answer to their own question', () => {
  n = 0;
  const units = [u('c1', '問題？'), u('c2', '回答。'), u('c1', '你說錯了。'), u('c1', '另外的話。')];
  const p = parents({ s1: 's0', s2: 's1' });
  const view = exchangeView(units, [{ from: 0, to: 3, kind: 'cross' }], { speechActOf: (id) => (id === 's0' ? 'question' : 'assertion'), hostActOf: () => undefined, isAttack: () => false, parentOf: p });
  assert.deepEqual(view.followUpTargets(), [{ unit: 's2', question: 's0', reply: 's1' }]);
});

test('the kind of each turn is the user\'s: neighbouring turns of one kind become one section, unclassified turns are not saved', () => {
  const turns = [{ from: 0, to: 1 }, { from: 2, to: 2 }, { from: 3, to: 5 }, { from: 6, to: 7 }, { from: 8, to: 9 }];
  assert.deepEqual(sectionsFromTurns(turns, [null, null, null, null, null]), []);
  const sections = sectionsFromTurns(turns, ['statement', null, 'cross', 'cross', 'question']);
  assert.deepEqual(sections, [
    { from: 0, to: 1, kind: 'statement' },
    { from: 3, to: 7, kind: 'cross' },
    { from: 8, to: 9, kind: 'question' },
  ]);
  assert.deepEqual(validateSections(sections, 10), sections);
  // 畫面看到沒分類；分析時當成申論
  assert.equal(kindAt(sections, 2), null);
  assert.equal(sectionAt(sections, 2), 'statement');
  assert.equal(kindAt(sections, 5), 'cross');
});

test('kinds: a saved kind stays; a suggested kind fills only a turn with no kind; turns of one kind join', () => {
  const turns = [{ from: 0, to: 4 }, { from: 5, to: 9 }, { from: 10, to: 14 }];
  const saved = [{ from: 0, to: 4, kind: 'statement' as const }];
  const hints = new Map([[0, 'cross' as const], [5, 'cross' as const], [10, 'cross' as const]]);
  assert.deepEqual(fillKinds(turns, saved, hints), [{ from: 0, to: 4, kind: 'statement' }, { from: 5, to: 14, kind: 'cross' }]);
  assert.deepEqual(fillKinds(turns, null, new Map()), []);
});

test('no sections: every turn is unclassified and the analysis reads one statement', () => {
  assert.equal(kindAt(null, 2), null);
  assert.equal(sectionAt(null, 2), 'statement');
  assert.deepEqual(defaultSections(4), [{ from: 0, to: 3, kind: 'statement' }]);
});

test('saved sections are checked: in order, not overlapping, known kinds, inside the transcript; gaps are allowed', () => {
  assert.deepEqual(validateSections([{ from: 0, to: 2, kind: 'cross' }, { from: 3, to: 4, kind: 'question' }], 5).length, 2);
  assert.deepEqual(validateSections([{ from: 1, to: 2, kind: 'cross' }], 5), [{ from: 1, to: 2, kind: 'cross' }]);
  assert.deepEqual(validateSections([], 5), []);
  for (const bad of ['x', [{ from: 3, to: 5, kind: 'cross' }], [{ from: 0, to: 4, kind: 'debate' }], [{ from: 0, to: 2, kind: 'cross' }, { from: 2, to: 4, kind: 'cross' }], [{ from: 3, to: 4, kind: 'cross' }, { from: 0, to: 1, kind: 'cross' }], [{ from: 2, to: 1, kind: 'cross' }]])
    assert.throws(() => validateSections(bad, 5));
});

test('several questions in one turn of the asker share the reply window', () => {
  n = 0;
  const units = [u('mod', '會不會更方便？'), u('mod', '會不會更安全？'), u('c1', '我的回答。'), u('mod', '請乙回答。'), u('c2', '乙的回答。'), u('mod', '下一題？'), u('c1', '晚來的話。')];
  const w = replyWindows(units, ['s0', 's1'], ['c1', 'c2'], parents({}));
  assert.deepEqual(w.map((x) => [x.question, x.candidate, x.units.join()]), [
    ['s0', 'c1', 's2'],
    ['s0', 'c2', 's4'],
    ['s1', 'c1', 's2'],
    ['s1', 'c2', 's4'],
  ]);
});

test('sameSections compares from, to and kind in order; none, null and an empty list are the same', () => {
  const a = [{ from: 0, to: 4, kind: 'cross' as const }, { from: 5, to: 9, kind: 'question' as const }];
  assert.ok(sameSections(a, a.map((s) => ({ kind: s.kind, to: s.to, from: s.from }))));
  assert.ok(sameSections(null, undefined));
  assert.ok(sameSections([], null));
  assert.ok(!sameSections(a, [a[0]]));
  assert.ok(!sameSections(a, [a[0], { ...a[1], kind: 'statement' }]));
  assert.ok(!sameSections(a, null));
});

// ---- 討論點 ----

const PU = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, idx: i }));
const PTS = [
  { id: 'p1', title: '營養午餐', units: ['s0', 's2', 's5'] },
  { id: 'p2', title: '松山機場', units: ['s2', 's3'] },
  { id: 'p10', title: '都更', units: ['s6', 's7'] },
];

test('points of a unit: a unit can be in several points, in point order', () => {
  const of = pointsOf(PTS);
  assert.deepEqual(of.get('s2'), ['p1', 'p2']);
  assert.deepEqual(of.get('s0'), ['p1']);
  assert.equal(of.get('s4'), undefined);
  assert.deepEqual(sortPointIds(['p10', 'p2', 'p1', 'p2']), ['p1', 'p2', 'p10']);
});

test('effective points: the list of a corrected unit replaces its points; units stay in time order; titles follow', () => {
  const ids = (edits: Record<string, { points?: string[]; title?: string }>) => effPoints(PTS, edits, PU).map((p) => p.units);
  assert.deepEqual(ids({}), [['s0', 's2', 's5'], ['s2', 's3'], ['s6', 's7']], 'no correction: the model points');
  assert.deepEqual(ids({ s0: { points: ['p1', 'p2'] } }), [['s0', 's2', 's5'], ['s0', 's2', 's3'], ['s6', 's7']], 'add to a second point');
  assert.deepEqual(ids({ s2: { points: ['p2'] } }), [['s0', 's5'], ['s2', 's3'], ['s6', 's7']], 'take out of one of two points');
  assert.deepEqual(ids({ s2: { points: [] } }), [['s0', 's5'], ['s3'], ['s6', 's7']], 'take out of all points');
  assert.deepEqual(ids({ s4: { points: ['p10'] } }), [['s0', 's2', 's5'], ['s2', 's3'], ['s4', 's6', 's7']], 'add a unit that had none, at its place in time');
  const emptied = effPoints(PTS, new Map([['s6', { points: [] }], ['s7', { points: [] }], ['p10', { title: '都更的同意門檻' }]]), PU);
  assert.deepEqual(emptied.map((p) => [p.id, p.title, p.units.length]), [['p1', '營養午餐', 3], ['p2', '松山機場', 2], ['p10', '都更的同意門檻', 0]], 'an emptied point keeps its id; the title follows the correction');
  assert.deepEqual(ids({ s99: { points: ['p1'] }, s0: { points: ['p1', 'p77'] } })[0], ['s0', 's2', 's5'], 'unknown units and unknown points are ignored');
  assert.deepEqual(PTS[0].units, ['s0', 's2', 's5'], 'the model points are not changed');
});

test('a point as a chain: the id and title of the point, parents only inside the point', () => {
  const parent: Record<string, string> = { s2: 's0', s3: 's2', s5: 's4', s7: 's6' };
  const chains = pointChains(PTS, (id) => parent[id]);
  assert.deepEqual(chains.map((c) => [c.id, c.title, c.ids]), [['p1', '營養午餐', ['s0', 's2', 's5']], ['p2', '松山機場', ['s2', 's3']], ['p10', '都更', ['s6', 's7']]]);
  assert.deepEqual(chains[0].parent, { s2: 's0' }, 's5 replies to s4, which is in no point: s5 is a root');
  assert.deepEqual(chains[1].parent, { s3: 's2' }, 's2 replies to s0, which is in another point');
});
