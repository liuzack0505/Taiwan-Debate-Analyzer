// 找回應連結（src/lib/server/reply-links.ts）：逐字稿的格式、請求（快取標記只在逐字稿那段）、檢查、重問一次、留下通過的部分；chatFull 帶回花費
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildLinkMessages, candidateTurns, LINK_SYSTEM, linkIndex, linkTranscript, linkTurn, roleName, validateLinks, type LinkContext, type LinkUnit } from '../src/lib/server/reply-links.ts';
import { chatFull, SpeakerError, type ChatInput } from '../src/lib/server/speakers.ts';

// 申論：主持人 s0（程序）、c1 s1；交叉詰問：主持人 s2（背景）、c1 s3 s4、c2 s5 s6；媒體提問：other s7（提問）、c2 s8
const spec: [string, string, number][] = [
  ['mod', '歡迎收看。', 0],
  ['c1', '大家好。', 1],
  ['mod', '交叉詰問開始。', 2],
  ['c1', '你的政策失敗了。', 3],
  ['c1', '你要怎麼負責？', 4],
  ['trimmed', '廣告', 5],
  ['c2', '我沒有失敗。', 6],
  ['c2', '你才失敗。', 7],
  ['other', '請問兩位交通怎麼做？', 8],
  ['c2', '我會蓋捷運。', 9],
];
const units: LinkUnit[] = spec.map(([speaker, text, cue], i) => ({ id: `s${i}`, speaker, text, cue }));
const acts: Record<string, string> = { s0: 'procedural', s2: 'context', s8: 'question' };
const ctx: LinkContext = {
  units,
  sections: [{ from: 0, to: 1, kind: 'statement' }, { from: 2, to: 7, kind: 'cross' }, { from: 8, to: 9, kind: 'question' }],
  hostActOf: (id) => acts[id],
  nameOf: roleName([{ id: 'c1', name: '沈伯洋', label: '1號 沈伯洋' }, { id: 'c2', name: '蔣萬安', label: '2號 蔣萬安' }]),
};
const index = linkIndex(ctx);
const turns = candidateTurns(units);

test('the transcript has a line per section kind, an empty line before each turn, host tags, and no skipped content', () => {
  assert.equal(
    linkTranscript(ctx),
    [
      '## 段落：申論或結論',
      '',
      's0|主持人（程序）|歡迎收看。',
      '',
      's1|沈伯洋|大家好。',
      '',
      '## 段落：交叉詰問',
      '',
      's2|主持人（背景）|交叉詰問開始。',
      '',
      's3|沈伯洋|你的政策失敗了。',
      's4|沈伯洋|你要怎麼負責？',
      '',
      's6|蔣萬安|我沒有失敗。',
      's7|蔣萬安|你才失敗。',
      '',
      '## 段落：媒體提問',
      '',
      's8|媒體提問人（提問）|請問兩位交通怎麼做？',
      '',
      's9|蔣萬安|我會蓋捷運。',
    ].join('\n')
  );
  assert.deepEqual(turns.map((t) => t.map((u) => u.id)), [['s1'], ['s3', 's4'], ['s6', 's7'], ['s9']]);
});

test('the request: the system prompt, then the transcript with cache_control, then the turn; only the transcript part is cached', () => {
  const m = buildLinkMessages('T', turns[1], '沈伯洋');
  assert.equal(m.length, 2);
  assert.deepEqual(m[0], { role: 'system', content: LINK_SYSTEM });
  assert.deepEqual(m[1].content, [
    { type: 'text', text: '整場辯論的逐字稿：\n\nT', cache_control: { type: 'ephemeral' } },
    { type: 'text', text: '請標註這一輪：沈伯洋的發言，單位 s3、s4。' },
  ]);
  assert.match(LINK_SYSTEM, /"ritual": true/);
});

test('the check: parents must exist, be earlier, be by another speaker, and a host parent must be a question; ritual has no parents', () => {
  const turn = turns[2]; // s6 s7（蔣萬安）
  const ok = validateLinks({ units: [{ id: 's6', parents: ['s4', 's3'] }, { id: 's7', parents: [] }] }, turn, index);
  assert.deepEqual(ok, { units: [{ id: 's6', parents: ['s4', 's3'], ritual: false }, { id: 's7', parents: [], ritual: false }], errors: [] });
  const bad = validateLinks({ units: [{ id: 's6', parents: ['s9', 's2', 'x1', 's3'] }, { id: 's6' }, { id: 's1' }, { id: 's7', parents: ['s6'] }] }, turn, index);
  assert.deepEqual(bad.units, [{ id: 's6', parents: ['s3'], ritual: false }, { id: 's7', parents: [], ritual: false }]);
  assert.deepEqual(bad.errors, ['s6 的上層 s9 不在它之前', 's6 的上層 s2 不是提問', 's6 的上層 x1 不存在', 's6 出現兩次', 's1 不在這一輪', 's7 的上層 s6 是同一個人說的']);
  assert.deepEqual(validateLinks({ units: [{ id: 's6', parents: [] }] }, turn, index).errors, ['少了 s7']);
  const ritual = validateLinks({ units: [{ id: 's9', ritual: true, parents: ['s8'] }] }, turns[3], index);
  assert.deepEqual(ritual, { units: [{ id: 's9', parents: [], ritual: true }], errors: ['s9 標了 ritual 又有上層'] });
  assert.deepEqual(validateLinks({ nope: 1 }, turn, index).errors, ['沒有 units 陣列']);
  // 媒體的提問可以當上層
  assert.deepEqual(validateLinks({ units: [{ id: 's9', parents: ['s8'] }] }, turns[3], index).errors, []);
});

test('linkTurn: a bad answer is asked again with the reasons; the first parent is kept; the cost is summed', async () => {
  const calls: ChatInput[][] = [];
  const answers = ['不是 JSON', JSON.stringify({ units: [{ id: 's6', parents: ['s4', 's3'] }, { id: 's7', ritual: true }] })];
  const r = await linkTurn(turns[2], 'T', index, '蔣萬安', {
    model: 'm',
    chatFn: async (messages, opts) => {
      calls.push(messages);
      assert.equal(opts.model, 'm');
      return { content: answers[calls.length - 1], usage: { cost: 0.01 } };
    },
  });
  assert.deepEqual(r.parents, [['s6', 's4'], ['s7', null]]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.requests, 2);
  assert.equal(r.cost, 0.02);
  assert.equal(calls[1].length, 4); // 原本的兩則、模型的回答、問題
  assert.deepEqual(calls[1][2], { role: 'assistant', content: '不是 JSON' });
  assert.match(calls[1][3].content as string, /^這個回答有問題，請修正後重新輸出完整的 JSON：\n不是 JSON：/);
});

test('linkTurn: after a second bad answer the valid parts are kept; a network error is thrown', async () => {
  let n = 0;
  const r = await linkTurn(turns[2], 'T', index, '蔣萬安', { chatFn: async () => ({ content: JSON.stringify({ units: [{ id: 's6', parents: ['s2', 's3'] }] }), usage: {} }), model: 'm' }).then((x) => (n++, x));
  assert.equal(n, 1);
  assert.equal(r.requests, 2);
  assert.deepEqual(r.parents, [['s6', 's3'], ['s7', null]]);
  assert.deepEqual(r.errors, ['s6 的上層 s2 不是提問', '少了 s7']);
  assert.equal(r.cost, 0);
  await assert.rejects(linkTurn(turns[2], 'T', index, '蔣萬安', { model: 'm', chatFn: async () => { throw new SpeakerError('無法連到 OpenRouter'); } }), /無法連到 OpenRouter/);
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(linkTurn(turns[2], 'T', index, '蔣萬安', { model: 'm', signal: ac.signal, chatFn: async () => ({ content: '{}', usage: {} }) }), /已取消/);
});

test('chatFull sends parts with cache_control, leaves out temperature when asked, adds extra fields and returns the usage with the cost', async () => {
  const before = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'k';
  try {
    let sent: Record<string, unknown> = {};
    const messages = buildLinkMessages('T', turns[0], '沈伯洋');
    const r = await chatFull(messages, {
      model: 'anthropic/claude-haiku-5.5',
      temperature: null,
      extra: { max_tokens: 8000, usage: { include: true } },
      fetchImpl: async (_url, init) => {
        sent = JSON.parse(init.body);
        return { ok: true, json: async () => ({ choices: [{ message: { content: '{"units":[]}' } }], usage: { prompt_tokens: 10, cost: 0.0012, prompt_tokens_details: { cached_tokens: 8 } } }) };
      },
    });
    assert.equal(r.content, '{"units":[]}');
    assert.equal(r.usage.cost, 0.0012);
    assert.equal('temperature' in sent, false);
    assert.equal(sent.max_tokens, 8000);
    assert.deepEqual(sent.usage, { include: true });
    assert.deepEqual((sent.messages as ChatInput[])[1].content, messages[1].content);
    // 沒說就送 temperature 0（其他步驟照舊）
    await chatFull([{ role: 'user', content: 'x' }], { fetchImpl: async (_u, init) => ((sent = JSON.parse(init.body)), { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }) });
    assert.equal(sent.temperature, 0);
  } finally {
    if (before === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = before;
  }
});
