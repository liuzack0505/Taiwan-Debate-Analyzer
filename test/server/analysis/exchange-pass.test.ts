// 回應的連線（src/lib/server/analysis/exchange-pass.ts）：輪次和 cue 的範圍、逐字稿、請求、檢查（cue 換成單位和句子的位置）、重問一次、模擬的連線、給複查的逐字稿
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildExchangeMessages,
  exchangeIndex,
  exchangeTranscript,
  exchangeTurn,
  EXCHANGE_REQUEST,
  EXCHANGE_SYSTEM,
  roleName,
  unitTranscript,
  validateTurn,
  type ExchangeUnit,
} from '#lib/server/analysis/exchange-pass.ts';
import type { ChatAdapter as ChatFn } from '#lib/server/model-call.ts';
import { usingModel } from '../../helpers/model.ts';
import { mockLinks } from '#lib/server/analysis/mock.ts';
import { exchangeView } from '#lib/rule/exchanges.ts';
import { ModelCallError } from '#lib/server/model-call.ts';

// cue：0-1 主持人 s0；2-3 甲 s1、4 甲 s2；5 略過 s3；6 甲 s4；7-8 乙 s5、9 乙 s6
const units: ExchangeUnit[] = [
  { id: 's0', speaker: 'mod', text: '歡迎。請甲提問。', cue: 0 },
  { id: 's1', speaker: 'c1', text: '先講背景。', cue: 2 },
  { id: 's2', speaker: 'c1', text: '你要怎麼做？', cue: 4 },
  { id: 's3', speaker: 'trimmed', text: '廣告', cue: 5 },
  { id: 's4', speaker: 'c1', text: '你的政策失敗。', cue: 6 },
  { id: 's5', speaker: 'c2', text: '我會這樣做。', cue: 7 },
  { id: 's6', speaker: 'c2', text: '政策沒有失敗。', cue: 9 },
];
const index = exchangeIndex(units, 10);
const name = roleName([
  { id: 'c1', name: '甲' },
  { id: 'c2', name: '乙' },
]);
const [, t1, , t3] = index.turns;
const answer = (...contents: unknown[]): { chatFn: ChatFn; calls: Parameters<ChatFn>[] } => {
  const calls: Parameters<ChatFn>[] = [];
  let n = 0;
  return {
    calls,
    chatFn: async (...a) => (
      calls.push(a),
      {
        content: typeof contents[n] === 'string' ? (contents[n++] as string) : JSON.stringify(contents[n++]),
        usage: { cost: 0.002 },
      }
    ),
  };
};

test('turns: units of one speaker in a row with their cue ranges; skipped content is no turn and splits a turn', () => {
  assert.deepEqual(index.turns, [
    { speaker: 'mod', units: [{ id: 's0', from: 0, to: 1 }] },
    {
      speaker: 'c1',
      units: [
        { id: 's1', from: 2, to: 3 },
        { id: 's2', from: 4, to: 4 },
      ],
    },
    { speaker: 'c1', units: [{ id: 's4', from: 6, to: 6 }] },
    {
      speaker: 'c2',
      units: [
        { id: 's5', from: 7, to: 8 },
        { id: 's6', from: 9, to: 9 },
      ],
    },
  ]);
  assert.equal(index.unitAt.get(3), 's1');
  assert.equal(index.unitAt.has(5), false); // 略過的內容不能被指到
});

test('the transcript marks every cue; the request caches it and names the turn by its cues and unit starts', () => {
  const text = exchangeTranscript(index, (c) => ` 第${c}段 `, name);
  assert.equal(text.split('\n\n')[1], '【甲】\n⟨2⟩第2段⟨3⟩第3段\n⟨4⟩第4段');
  assert.ok(!text.includes('⟨5⟩'));
  const m = buildExchangeMessages(text, t1, '甲');
  assert.equal(m[0].content, EXCHANGE_SYSTEM);
  // 主持程序的話（交出發言權、報時間、道謝）不是回應，也不是問
  assert.match(
    EXCHANGE_SYSTEM,
    /只是主持程序的話（[^）]*）不是在回應誰，也不是在問誰：replies 是空陣列，asks 是 false。/,
  );
  const parts = m[1].content as { text: string; cache_control?: unknown }[];
  assert.deepEqual(parts[0].cache_control, { type: 'ephemeral' });
  assert.equal(parts[1].text, '請標註這一輪：【甲】的發言，小段 2 到 4；給的單位開頭是 2、4。');
  assert.deepEqual(EXCHANGE_REQUEST, { temperature: null, extra: { max_tokens: 12000, usage: { include: true } } });
});

const row = (from: number, to: number, replies: unknown = [], asks: unknown = false, setup: unknown = null) => ({
  from,
  to,
  replies,
  asks,
  setup,
});
const to = (...ids: string[]) => ({ replies: ids.map((unit) => ({ unit, spans: [] })) });

test('a valid answer: cues become unit ids; asks is kept only when true; setup points at a later unit of the same turn', () => {
  const a = validateTurn({ units: [row(2, 3, [], false, 4), row(4, 4, [], true)] }, t1, index);
  assert.deepEqual(a.errors, []);
  assert.deepEqual(a.links, [
    ['s1', { setup: 's2' }],
    ['s2', { asks: true }],
  ]);
  assert.deepEqual([...a.bad], []);
  const b = validateTurn({ units: [row(7, 8, [4]), row(9, 9, [6, 2, 3], true)] }, t3, index);
  assert.deepEqual(b.errors, []);
  assert.deepEqual(b.links, [
    ['s5', to('s2')],
    ['s6', { asks: true, ...to('s4', 's1') }],
  ]); // 同一個單位的兩段只算一次
  // 沒有 setup 欄位和 null 一樣
  assert.deepEqual(validateTurn({ units: [{ from: 2, to: 3, replies: [], asks: false }, row(4, 4)] }, t1, index), {
    links: [
      ['s1', {}],
      ['s2', {}],
    ],
    errors: [],
    bad: new Set(),
  });
});

test('spans: a cue is the sentence around it in the unit text (back and forward to strong punctuation); the spans of one target are in text order, each once', () => {
  // cue：0-3 甲 a（兩句，各兩個 cue）；4 乙 b；5 乙 c
  const us: ExchangeUnit[] = [
    { id: 'a', speaker: 'c1', text: '第一點，你超支。第二點，你延宕？', cue: 0 },
    { id: 'b', speaker: 'c2', text: '沒有延宕。', cue: 4 },
    { id: 'c', speaker: 'c2', text: '也沒有超支。', cue: 5 },
  ];
  const cues = ['第一點，', ' 你超支。 ', '第二點，', '你延宕？', '沒有延宕。', '逐字稿和單位的文字不一樣'];
  const ix = exchangeIndex(us, 6, (c) => cues[c]);
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((c) => ix.spanAt.get(c)),
    [
      [0, 8],
      [0, 8],
      [8, 16],
      [8, 16],
      [0, 5],
    ],
  );
  assert.equal(ix.spanAt.has(5), false); // 在單位的文字裡找不到位置
  assert.equal(index.spanAt.size, 0); // 沒有給 cue 的文字：沒有位置
  const r = validateTurn({ units: [row(4, 4, [3]), row(5, 5, [3, 2, 1, 4])] }, ix.turns[1], ix);
  assert.deepEqual(r.links, [
    ['b', { replies: [{ unit: 'a', spans: [[8, 16]] }] }],
    [
      'c',
      {
        replies: [
          {
            unit: 'a',
            spans: [
              [0, 8],
              [8, 16],
            ],
          },
        ],
      },
    ],
  ]);
  assert.match(r.errors[0], /5–5 的 replies[\s\S]*不對的編號：4/); // 自己這一輪的話
});

test('the structure must be the given units, once and in order; else the whole answer is refused', () => {
  for (const bad of [
    {},
    { units: [] },
    { units: [row(2, 4)] },
    { units: [row(2, 3)] },
    { units: [row(4, 4), row(2, 3)] },
    { units: [row(2, 3), row(4, 4), row(6, 6)] },
  ]) {
    const r = validateTurn(bad, t1, index);
    assert.equal(r.links, null, JSON.stringify(bad));
    assert.ok(r.errors.length);
  }
  assert.match(validateTurn({ units: [row(2, 3)] }, t1, index).errors[0], /少了單位 4–4/);
  assert.match(validateTurn({ units: [row(2, 3), row(4, 4), row(6, 6)] }, t1, index).errors[0], /多了單位 \[6,6\]/);
  assert.match(validateTurn({ units: [row(2, 4), row(4, 4)] }, t1, index).errors[0], /第 1 個單位要是 2–3/);
});

test('a field that breaks a rule is not used and gives a reason; the other fields and units keep their links', () => {
  // replies：自己說的、之後的、略過的、不存在的都不行；有對的就留對的
  const r = validateTurn({ units: [row(7, 8, [7, 9, 5, 99], true), row(9, 9, [4, 8])] }, t3, index);
  assert.deepEqual(r.links, [
    ['s5', { asks: true }],
    ['s6', to('s2')],
  ]);
  assert.match(r.errors[0], /7–8 的 replies 只能是這個單位之前、別人說的話的編號；不對的編號：7、9、5、99/);
  assert.match(r.errors[1], /9–9 的 replies[\s\S]*不對的編號：8/);
  assert.deepEqual([...r.bad], []); // 形狀對，只是有不對的編號
  // setup：自己、前面的單位、別的輪次都不行
  const o = validateTurn({ units: [row(2, 3, [], false, 2), row(4, 4, [], true, 3)] }, t1, index);
  assert.deepEqual(o.links, [
    ['s1', {}],
    ['s2', { asks: true }],
  ]);
  assert.match(o.errors.join('\n'), /2–3 的 setup（2）要指自己這一輪裡後面的單位[\s\S]*4–4 的 setup（3）/);
  assert.match(validateTurn({ units: [row(2, 3, [], false, 7), row(4, 4)] }, t1, index).errors[0], /2–3 的 setup（7）/);
  // 形狀不對的欄位：沒有 asks、replies 不是陣列
  const s = validateTurn(
    {
      units: [
        { from: 7, to: 8, replies: [4] },
        { from: 9, to: 9, asks: 'yes', replies: 4 },
      ],
    },
    t3,
    index,
  );
  assert.deepEqual(s.links, [
    ['s5', to('s2')],
    ['s6', {}],
  ]);
  assert.deepEqual([...s.bad], ['s5', 's6']);
  assert.match(s.errors.join('\n'), /7–8 要有 asks[\s\S]*9–9 要有 asks[\s\S]*9–9 要有 replies/);
});

test('one request when the answer passes', async () => {
  const { chatFn, calls } = answer({ units: [row(7, 8, [4]), row(9, 9)] });
  const r = await usingModel(chatFn, () => exchangeTurn(t3, 'T', index, '乙', { model: 'x/y' }));
  assert.deepEqual(r, {
    links: [
      ['s5', to('s2')],
      ['s6', {}],
    ],
    errors: [],
    bad: [],
    requests: 1,
    cost: 0.002,
  });
  assert.equal(calls[0][1].model, 'x/y');
  assert.equal(calls[0][1].temperature, null);
});

test('a failed check is asked once more with the reasons; a field that still fails is not used', async () => {
  const bad = { units: [row(7, 8, [8]), row(9, 9, [], true)] };
  const { chatFn, calls } = answer(bad, bad);
  const r = await usingModel(chatFn, () => exchangeTurn(t3, 'T', index, '乙', { model: 'm' }));
  assert.equal(r.requests, 2);
  assert.equal(r.cost, 0.004);
  assert.deepEqual(calls[1][0].at(-2), { role: 'assistant', content: JSON.stringify(bad) });
  assert.match(String(calls[1][0].at(-1)!.content), /這個回答有問題[\s\S]*7–8 的 replies/);
  assert.deepEqual(r.links, [
    ['s5', {}],
    ['s6', { asks: true }],
  ]);
  assert.equal(r.errors.length, 1);
  assert.deepEqual(r.bad, []);
  const fixed = await usingModel(answer(bad, { units: [row(7, 8, [4]), row(9, 9)] }).chatFn, () =>
    exchangeTurn(t3, 'T', index, '乙', { model: 'm' }),
  );
  assert.deepEqual([fixed.errors, fixed.links[0][1]], [[], to('s2')]);
  // 欄位的形狀兩次都不對：那個單位記在 bad
  const shape = { units: [{ from: 7, to: 8, replies: [4] }, row(9, 9)] };
  const s = await usingModel(answer(shape, shape).chatFn, () => exchangeTurn(t3, 'T', index, '乙', { model: 'm' }));
  assert.deepEqual([s.bad, s.links[0]], [['s5'], ['s5', to('s2')]]);
});

test('two answers with a wrong structure: no unit of the turn has a link and all are bad; a structurally valid first answer is kept when the second is worse', async () => {
  const r = await usingModel(answer('不是 JSON', { units: [] }).chatFn, () =>
    exchangeTurn(t3, 'T', index, '乙', { model: 'm' }),
  );
  assert.deepEqual(r.links, [
    ['s5', {}],
    ['s6', {}],
  ]);
  assert.deepEqual(r.bad, ['s5', 's6']);
  assert.equal(r.requests, 2);
  assert.ok(r.errors.length);
  const first = { units: [row(7, 8, [4, 8]), row(9, 9)] };
  const kept = await usingModel(answer(first, '壞掉').chatFn, () => exchangeTurn(t3, 'T', index, '乙', { model: 'm' }));
  assert.deepEqual(kept.links[0], ['s5', to('s2')]);
  assert.deepEqual(kept.bad, []);
  assert.match(kept.errors[0], /不是 JSON/);
});

test('a cancel stops before the request; a network error is thrown', async () => {
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    usingModel(answer({}).chatFn, () => exchangeTurn(t3, 'T', index, '乙', { signal: ac.signal, model: 'm' })),
    ModelCallError,
  );
  await assert.rejects(
    usingModel(
      async () => {
        throw new ModelCallError('斷線');
      },
      () => exchangeTurn(t3, 'T', index, '乙', { model: 'm' }),
    ),
    /斷線/,
  );
});

test('mock links from the turn order and the categories: a question mark asks and the next candidate replies; a later defense replies to the nearest attack on the candidate, which makes that unit an attack', () => {
  const u = (speaker: string, text: string, i: number) => ({ id: `s${i}`, speaker, text });
  const list = [
    ['other', '請問兩位怎麼做？'],
    ['c1', '我會這樣做。'],
    ['mod', '請乙回答。'],
    ['c2', '我不同意。'],
    ['c2', '那你呢？'],
    ['trimmed', '廣告'],
    ['c1', '我回答你。'],
    ['c1', '補充。'],
  ].map(([s, t], i) => u(s, t, i));
  assert.deepEqual(mockLinks(list), [
    ['s0', { asks: true }],
    ['s1', to('s0')],
    ['s2', {}],
    ['s3', to('s0')],
    ['s4', { asks: true }],
    ['s6', to('s4')],
    ['s7', to('s4')],
  ]);
  assert.deepEqual(mockLinks([u('c1', '大家好。', 0), u('c2', '大家好。', 1)]), [
    ['s0', {}],
    ['s1', {}],
  ]);
  // 只有申論（沒有問號）：那位候選人之後的防禦回應最近一句攻擊他的話；被回應的那一句才是「攻擊」
  const st = [
    u('c1', '我的政見。', 0),
    u('c2', '他的工程延宕。', 1),
    u('c2', '他還超支。', 2),
    u('c1', '那不是事實。', 3),
    u('c1', '政府也有問題。', 4),
  ];
  const lab: Record<string, { function: string; target: string }> = {
    s0: { function: 'acclaim', target: 'none' },
    s1: { function: 'attack', target: 'c1' },
    s2: { function: 'attack', target: 'c1' },
    s3: { function: 'defense', target: 'c2' },
    s4: { function: 'attack', target: 'other_actor' },
  };
  const links = mockLinks(st, (id) => lab[id]);
  assert.deepEqual(links, [
    ['s0', {}],
    ['s1', {}],
    ['s2', {}],
    ['s3', to('s2')],
    ['s4', {}],
  ]);
  assert.deepEqual(exchangeView(st, new Map(links)).tracks(), [['s2', 's3']]);
});

test('the transcript for the recheck: section headings, a blank line between turns, one line for each unit, no skipped content', () => {
  const text = unitTranscript(units, [{ from: 0, to: 6, kind: 'cross' }], name);
  assert.equal(
    text,
    '## 段落：交叉詰問\n\ns0|主持人|歡迎。請甲提問。\n\ns1|甲|先講背景。\ns2|甲|你要怎麼做？\ns4|甲|你的政策失敗。\n\n## 段落：申論或結論\n\ns5|乙|我會這樣做。\ns6|乙|政策沒有失敗。',
  );
});
