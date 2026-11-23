// 段落、回應的連線（標籤、討論線、判斷的依據、反應）、討論線的圖
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { pointChains, pointsOf, defaultSections, exchangeView, kindAt, sectionAt, sectionsFromTurns, validateSections, fillKinds } from '../src/lib/shared/exchanges.ts';
import type { Sentence, UnitLink } from '../src/lib/shared/types.ts';

let n = 0;
const u = (speaker: string, text = '一段話。'): Sentence => {
  const idx = n++;
  return { id: `s${idx}`, idx, speaker, start: idx * 10, end: idx * 10 + 9, text, cue: idx };
};
const links = (m: Record<string, UnitLink>) => new Map(Object.entries(m));
const asks: UnitLink = { asks: true };
const re = (...to: string[]): UnitLink => ({ replies: to.map((unit) => ({ unit, spans: [] })) });

test('a question, its answer and the reaction of the asker: tags, parents, children and one track', () => {
  n = 0;
  const units = [u('c1', '你知道原因嗎？'), u('c2', '原因是產權。'), u('c1', '你說的不對。')];
  const v = exchangeView(units, links({ s0: asks, s1: re('s0'), s2: re('s1') }));
  assert.deepEqual(['s0', 's1', 's2'].map(v.replyKind), [null, 'response', 'reaction']);
  assert.equal(v.isQuestion('s0'), true);
  assert.equal(v.isQuestion('s1'), false);
  assert.deepEqual(v.parents('s2'), [{ unit: 's1', spans: [] }]);
  assert.deepEqual(v.children('s0'), ['s1']);
  assert.deepEqual(v.linkOf('s0'), { asks: true });
  assert.deepEqual(v.tracks(), [['s0', 's1', 's2']]);
});

test('tags are derived: a unit nobody replies to has none; a unit with a reply and no question is an attack; a lead-in is context', () => {
  n = 0;
  const units = [u('c1', '你的政策失敗。'), u('c1', '先講背景。'), u('c1', '你還超支。'), u('c2', '沒有超支。'), u('c2', '大家好。')];
  const v = exchangeView(units, links({ s0: {}, s1: { setup: 's2' }, s2: {}, s3: re('s2'), s4: {} }));
  assert.deepEqual(['s0', 's1', 's2', 's3', 's4', 's9'].map(v.replyKind), [null, null, null, 'response', null, null]);
  assert.deepEqual(v.evidence(), []); // 攻擊沒有要判斷的回答
  assert.deepEqual(v.tracks(), [['s1', 's2', 's3']]);
});

test('tracks: units joined by reply and setup links, in time order; a question alone is a track; an attack nobody answers and its lead-in are not', () => {
  n = 0;
  const units = [u('c1', '問一？'), u('other', '問二？'), u('c2', '答一。'), u('c2', '答二。'), u('c1', '閒話。'), u('c1', '鋪陳。'), u('c1', '沒人回應的攻擊。'), u('c2', '沒人回答的問題？')];
  const v = exchangeView(units, links({ s0: asks, s1: asks, s2: re('s0'), s3: re('s1'), s4: {}, s5: { setup: 's6' }, s6: {}, s7: asks }));
  assert.deepEqual(v.tracks(), [['s0', 's2'], ['s1', 's3'], ['s7']]);
  assert.equal(v.setupOf('s5'), 's6');
  assert.equal(v.replyKind('s6'), null);
  assert.deepEqual(exchangeView(units, new Map()).tracks(), []);
});

test('setup: a lead-in points at a later unit of the same speaker and is in its track; other pointers do not count', () => {
  n = 0;
  const units = [u('c1', '先講背景。'), u('c1', '再講一點。'), u('c1', '所以你要怎麼做？'), u('c2', '我會這樣做。'), u('c2', '補充。')];
  const v = exchangeView(units, links({ s0: { setup: 's2' }, s1: { setup: 's2' }, s2: asks, s3: { ...re('s2'), setup: 's2' }, s4: { setup: 's3' } }));
  assert.deepEqual(['s0', 's1', 's2', 's3', 's4'].map(v.setupOf), ['s2', 's2', undefined, undefined, undefined]); // 別人的單位、前面的單位不算
  assert.deepEqual(['s0', 's1', 's4'].map(v.replyKind), [null, null, null]);
  assert.deepEqual(v.tracks(), [['s0', 's1', 's2', 's3']]);
});

test('a follow-up: a reaction that asks is a question of its own; the answer to it is a response and is evidence for both questions', () => {
  n = 0;
  const units = [u('c1', '你會不會做？'), u('c2', '先講別的。'), u('c1', '你沒有回答，會不會？'), u('c2', '我會做。')];
  const plain = exchangeView(units, links({ s0: asks, s1: re('s0'), s2: re('s1'), s3: re('s2') }));
  assert.deepEqual(['s2', 's3'].map(plain.replyKind), ['reaction', 'reaction']); // 對一個反應說的話也是反應
  assert.deepEqual(plain.evidence(), [{ question: 's0', candidate: 'c2', units: ['s1'] }]);
  const v = exchangeView(units, links({ s0: asks, s1: re('s0'), s2: { asks: true, ...re('s1') }, s3: re('s2') }));
  assert.deepEqual(['s2', 's3'].map(v.replyKind), ['reaction', 'response']);
  assert.deepEqual(v.evidence(), [
    { question: 's0', candidate: 'c2', units: ['s1', 's3'] },
    { question: 's2', candidate: 'c2', units: ['s3'] },
  ]);
});

test('a unit with several parents: it is under each of them, joins their tracks and is evidence for each question; a reply makes its target an attack', () => {
  n = 0;
  const units = [u('c1', '第一個？'), u('c1', '第二個？'), u('c1', '閒話。'), u('c2', '一起回答。'), u('c2', '回應閒話。')];
  const v = exchangeView(units, links({ s0: asks, s1: asks, s2: {}, s3: re('s0', 's1'), s4: re('s2') }));
  assert.deepEqual(v.pointsAt('s3'), ['s0', 's1']);
  assert.deepEqual([v.children('s0'), v.children('s1')], [['s3'], ['s3']]);
  assert.deepEqual(v.tracks(), [['s0', 's1', 's3'], ['s2', 's4']]);
  assert.deepEqual(['s2', 's4'].map(v.replyKind), [null, 'response']);
  assert.deepEqual(v.evidence().map((e) => [e.question, e.units]), [['s0', ['s3']], ['s1', ['s3']]]);
  // 對著一個問題和一個回應說：不是每個對象都是回應，所以是回應
  n = 0;
  const mixed = [u('other', '問？'), u('c1', '答。'), u('c2', '也答，順便反駁。'), u('c2', '只反駁。')];
  const m = exchangeView(mixed, links({ s0: asks, s1: re('s0'), s2: re('s0', 's1'), s3: re('s1') }));
  assert.deepEqual(['s2', 's3'].map(m.replyKind), ['response', 'reaction']);
});

test('evidence: one item for each candidate who responds below the question; the asker and the moderator are never judged; an attack has none', () => {
  n = 0;
  const units = [u('other', '請問兩位？'), u('c1', '甲的回答。'), u('mod', '請乙回答。'), u('c2', '乙的回答。'), u('c1', '你亂講。'), u('c2', '我沒有。')];
  const v = exchangeView(units, links({ s0: asks, s1: re('s0'), s2: re('s0'), s3: re('s0'), s4: {}, s5: re('s4') }));
  assert.deepEqual(v.evidence(), [
    { question: 's0', candidate: 'c1', units: ['s1'] },
    { question: 's0', candidate: 'c2', units: ['s3'] },
  ]);
  // 問的人在自己的問題下面的回應不算：甲問、乙反問、甲回答
  n = 0;
  const back = [u('c1', '你做了什麼？'), u('c2', '那你呢？'), u('c1', '我做了很多。')];
  const b = exchangeView(back, links({ s0: asks, s1: { asks: true, ...re('s0') }, s2: re('s1') }));
  assert.deepEqual(['s1', 's2'].map(b.replyKind), ['response', 'response']);
  assert.deepEqual(b.evidence(), [
    { question: 's0', candidate: 'c2', units: ['s1'] },
    { question: 's1', candidate: 'c1', units: ['s2'] },
  ]);
});

test('reactions to judge: candidate units that react to a response, with the units they react to and the unit those respond to', () => {
  n = 0;
  const units = [u('other', '請問？'), u('c1', '答一。'), u('c1', '答二。'), u('c2', '他沒有回答。'), u('mod', '謝謝。'), u('c2', '對主持人說。'), u('mod', '主持人的反應。'), u('c2', '兩個都不對。')];
  const v = exchangeView(units, links({ s0: asks, s1: re('s0'), s2: re('s0'), s3: re('s2'), s4: {}, s5: re('s4'), s6: re('s3'), s7: re('s1', 's2') }));
  assert.equal(v.replyKind('s5'), 'response'); // 對著的話不是回應
  assert.equal(v.replyKind('s6'), 'reaction');
  assert.deepEqual(v.reactions(), [
    { unit: 's3', exchange: 's0', reply: ['s2'] },
    { unit: 's7', exchange: 's0', reply: ['s1', 's2'] },
  ]); // 主持人的反應不判斷
});

test('links are read safely: later units, the unit itself, the same speaker, unknown ids and skipped content do not count; spans of one target are joined', () => {
  n = 0;
  const units = [u('c2', '先說。'), u('c1', '問？'), u('trimmed', '廣告'), u('c2', '答。'), u('c1', '後面的話。')];
  const v = exchangeView(
    units,
    links({
      s1: asks,
      s2: re('s1'),
      s3: { replies: [{ unit: 's3', spans: [] }, { unit: 's9', spans: [] }, { unit: 's2', spans: [] }, { unit: 's0', spans: [] }, { unit: 's4', spans: [] }, { unit: 's1', spans: [[0, 1]] }, { unit: 's1', spans: [[1, 2]] }] },
    }),
  );
  assert.deepEqual(v.parents('s3'), [{ unit: 's1', spans: [[0, 1], [1, 2]] }]);
  assert.deepEqual(v.pointsAt('s3'), ['s1']);
  assert.equal(v.linkOf('s2'), undefined);
  assert.deepEqual(v.children('s1'), ['s3']);
  assert.deepEqual(v.tracks(), [['s1', 's3']]);
});

test('replies to a unit: every unit below it, in time order; the question a reply answers is the nearest question above that another speaker asked', () => {
  n = 0;
  const units = [u('c1', '你會做嗎？'), u('c2', '先講別的。'), u('c1', '就是不會。'), u('c2', '再說一次會。')];
  const v = exchangeView(units, links({ s0: asks, s1: re('s0'), s2: re('s1'), s3: re('s2') }));
  assert.deepEqual(v.repliesTo('s0'), ['s1', 's2', 's3']);
  assert.deepEqual(v.repliesTo('s1'), ['s2', 's3']);
  assert.deepEqual(v.repliesTo('s3'), []);
  assert.equal(v.questionFor('s1', 's0'), 's0');
  assert.equal(v.questionFor('s3', 's2'), 's0');
  assert.equal(v.questionFor('s2', 's1'), undefined); // 上面只有他自己問的問題
});

test('a point as a graph: a reply edge for each parent inside the point with its spans, lead-ins in a row down to their unit, the layer of each unit and its first parent; a reply to a unit of another point is a reference on both sides', () => {
  n = 0;
  const units = [u('c1', '背景。'), u('c1', '再一點背景。'), u('c1', '問？'), u('c2', '答一。'), u('c2', '答二。'), u('c1', '不對。'), u('c2', '再答。'), u('other', '媒體問？'), u('c2', '答媒體。')];
  const v = exchangeView(
    units,
    links({ s0: { setup: 's2' }, s1: { setup: 's2' }, s2: asks, s3: { replies: [{ unit: 's2', spans: [[0, 2]] }] }, s4: re('s2'), s5: re('s3'), s6: re('s5', 's2'), s7: asks, s8: re('s7') }),
  );
  const [a, b, c] = pointChains(
    [
      { id: 'p1', title: '一', units: ['s0', 's1', 's2', 's3', 's4', 's5'] },
      { id: 'p2', title: '二', units: ['s7', 's8'] },
      { id: 'p3', title: '三', units: ['s6'] }, // s6 指到的 s5、s2 在別條討論線：那兩條線不畫，兩邊各記一個「回頭提」
    ],
    v,
  );
  assert.deepEqual(a, {
    id: 'p1',
    title: '一',
    ids: ['s0', 's1', 's2', 's3', 's4', 's5'],
    edges: [
      { from: 's2', to: 's3', kind: 'reply', spans: [[0, 2]] },
      { from: 's2', to: 's4', kind: 'reply', spans: [] },
      { from: 's3', to: 's5', kind: 'reply', spans: [] },
      { from: 's0', to: 's1', kind: 'setup', spans: [] },
      { from: 's1', to: 's2', kind: 'setup', spans: [] },
    ],
    layer: { s0: 0, s1: 1, s2: 2, s3: 3, s4: 3, s5: 4 },
    parent: { s3: 's2', s4: 's2', s5: 's3', s1: 's0', s2: 's1' },
    refs: [
      { unit: 's2', other: 's6', point: 'p3', back: false },
      { unit: 's5', other: 's6', point: 'p3', back: false },
    ],
  });
  assert.deepEqual([b.edges, b.layer, b.parent], [[{ from: 's7', to: 's8', kind: 'reply', spans: [] }], { s7: 0, s8: 1 }, { s8: 's7' }]);
  assert.deepEqual([b.refs, c.edges, c.layer], [[], [], { s6: 0 }]);
  assert.deepEqual(c.refs, [
    { unit: 's6', other: 's5', point: 'p1', back: true },
    { unit: 's6', other: 's2', point: 'p1', back: true },
  ]);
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

const PTS = [
  { id: 'p1', title: '營養午餐', units: ['s0', 's2', 's5'] },
  { id: 'p2', title: '松山機場', units: ['s3'] },
  { id: 'p10', title: '都更', units: ['s6', 's7'] },
];

test('points of a unit: the point each unit is in; a unit in no point has none', () => {
  const of = pointsOf(PTS);
  assert.deepEqual(of.get('s2'), ['p1']);
  assert.deepEqual(of.get('s3'), ['p2']);
  assert.deepEqual(of.get('s7'), ['p10']);
  assert.equal(of.get('s4'), undefined);
});

test('tracks: a reply that goes back over a later turn of that speaker does not join two tracks; a new question with its lead-in starts a track; a late reply and a statement that is only called back join the track of the unit on the other end', () => {
  n = 0;
  const units = [
    u('c2', '申論：我拆了圓環。'), // s0：沒有人直接回應，後來被回頭提
    u('c1', '第一題？'), // s1
    u('c2', '答第一題。'), // s2
    u('c1', '你剛才說拆圓環。'), // s3：回頭提 s0，為 s4 鋪陳
    u('c1', '第二題？'), // s4：也回頭提 s2（中間 c2 沒有再說話，是直接的），但它是有鋪陳的新問題
    u('c2', '答第二題。'), // s5
    u('c1', '第三題？'), // s6
    u('c2', '答第三題。'), // s7
    u('c2', '補充第一題。'), // s8：只回頭提 s1（c1 後來又說過話）：晚到的回應
    u('c1', '第四題？還有你第一題沒答。'), // s9：問題只有回頭提的線：自己一條線
  ];
  const v = exchangeView(units, links({ s1: asks, s2: re('s1'), s3: { setup: 's4', ...re('s0') }, s4: asks, s5: re('s4'), s6: { asks: true, ...re('s2') }, s7: re('s6'), s8: re('s1'), s9: { asks: true, ...re('s2') } }));
  assert.deepEqual(v.tracks(), [['s0', 's3', 's4', 's5'], ['s1', 's2', 's8'], ['s6', 's7'], ['s9']]);
  const chains = pointChains(v.tracks().map((t, i) => ({ id: `p${i + 1}`, title: '', units: t })), v);
  assert.deepEqual(chains[2].refs, [{ unit: 's6', other: 's2', point: 'p2', back: true }]);
  assert.deepEqual(chains[1].refs.map((r) => [r.unit, r.other, r.point, r.back]), [['s2', 's6', 'p3', false], ['s2', 's9', 'p4', false]]);
});

test('points can overlap: a unit is in the graph of every point it is in; a unit whose reply targets are all outside the point gets an indirect line to its nearest ancestor inside it; references go to the first point that has the other unit', () => {
  n = 0;
  // c1 問（s0），c2 答（s1），再一來一往（s2…s5；s5 回應 s4 和 s2）。媒體問（s6），c2 答（s7）
  const units = [u('c1', '兩件事？'), u('c2', '答。'), u('c1', '追問。'), u('c2', '再答。'), u('c1', '再追問。'), u('c2', '最後。'), u('other', '媒體問？'), u('c2', '答媒體。')];
  const v = exchangeView(units, links({ s0: asks, s1: { replies: [{ unit: 's0', spans: [[0, 2]] }] }, s2: re('s1'), s3: re('s2'), s4: re('s3'), s5: re('s4', 's2'), s6: asks, s7: re('s6') }));
  const points = [
    { id: 'p1', title: '全部', units: ['s0', 's1', 's2', 's3', 's4', 's5'] },
    { id: 'p2', title: '第一件', units: ['s0', 's1', 's4'] }, // s4 回應的 s3 不在這裡：往上 s2 也不在，再往上 s1 在
    { id: 'p3', title: '第二件', units: ['s0', 's1', 's2', 's5'] }, // s5 回應的 s2 在這裡：只有直接的線
    { id: 'p4', title: '別的', units: ['s0', 's7'] }, // s7 往上都不在這裡：沒有線
  ];
  assert.deepEqual(pointsOf(points).get('s0'), ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(pointsOf(points).get('s4'), ['p1', 'p2']);
  const [all, first, second, other] = pointChains(points, v);
  assert.deepEqual([all.ids, all.refs], [['s0', 's1', 's2', 's3', 's4', 's5'], []]);
  assert.equal(all.edges.some((e) => e.via), false);
  assert.deepEqual(first, {
    id: 'p2',
    title: '第一件',
    ids: ['s0', 's1', 's4'],
    edges: [
      { from: 's0', to: 's1', kind: 'reply', spans: [[0, 2]] },
      { from: 's1', to: 's4', kind: 'reply', spans: [], via: true },
    ],
    layer: { s0: 0, s1: 1, s4: 2 },
    parent: { s1: 's0', s4: 's1' },
    // 別的討論點裡的單位：在第一個有它的討論點（p1）
    refs: [
      { unit: 's1', other: 's2', point: 'p1', back: false },
      { unit: 's4', other: 's3', point: 'p1', back: true },
      { unit: 's4', other: 's5', point: 'p1', back: false },
    ],
  });
  assert.deepEqual(second.edges, [
    { from: 's0', to: 's1', kind: 'reply', spans: [[0, 2]] },
    { from: 's1', to: 's2', kind: 'reply', spans: [] },
    { from: 's2', to: 's5', kind: 'reply', spans: [] },
  ]);
  assert.deepEqual(second.refs, [
    { unit: 's2', other: 's3', point: 'p1', back: false },
    { unit: 's5', other: 's4', point: 'p1', back: true },
  ]);
  assert.deepEqual([other.edges, other.layer, other.parent], [[], { s0: 0, s7: 0 }, {}]);
  assert.deepEqual(other.refs, [{ unit: 's0', other: 's1', point: 'p1', back: false }]); // s7 回應的 s6 不在任何討論點：沒有可以跳去的地方
});

test('an indirect line goes to every nearest ancestor inside the point, and not past them', () => {
  n = 0;
  // c1 的 s0、s1；c2 的 s2 回應 s0、s3 回應 s1；c1 的 s4 回應 s2 和 s3；c2 的 s5 回應 s4
  const units = [u('c1'), u('c1'), u('c2'), u('c2'), u('c1'), u('c2')];
  const v = exchangeView(units, links({ s0: asks, s1: asks, s2: re('s0'), s3: re('s1'), s4: re('s2', 's3'), s5: re('s4') }));
  const edgesOf = (ids: string[]) => pointChains([{ id: 'p1', title: '', units: ids }], v)[0].edges.map((e) => [e.from, e.to, e.via ?? false]);
  assert.deepEqual(edgesOf(['s0', 's1', 's5']), [['s0', 's5', true], ['s1', 's5', true]]); // 往上兩層（s4，s2、s3）都不在：接到再上面一層
  assert.deepEqual(edgesOf(['s2', 's3', 's5']), [['s2', 's5', true], ['s3', 's5', true]]);
  assert.deepEqual(edgesOf(['s0', 's2', 's3', 's5']), [['s0', 's2', false], ['s2', 's5', true], ['s3', 's5', true]]); // 接到 s2 就不再接 s0
});
