// 整理討論點（src/lib/server/discussion-points.ts）：請求、檢查、重問一次、留下通過的部分、編號依時間；模擬的討論點
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildPointMessages, findPoints, POINT_REQUEST, POINT_SYSTEM, validatePoints } from '../src/lib/server/discussion-points.ts';
import { linkIndex, type LinkChatFn, type LinkUnit } from '../src/lib/server/reply-links.ts';
import { mockPoints } from '../src/lib/server/mock.ts';
import { SpeakerError } from '../src/lib/server/speakers.ts';

// mod s0（程序）、c1 s1 s2、c2 s3 s4、略過 s5、other s6（提問）、c1 s7、c2 s8、mod s9（背景）
const spec: [string, string][] = [
  ['mod', '歡迎收看。'],
  ['c1', '營養午餐要改善。'],
  ['c1', '松山機場要遷。'],
  ['c2', '午餐我們有做。'],
  ['c2', '機場不能說遷就遷，午餐也是。'],
  ['trimmed', '廣告'],
  ['other', '請問都更的門檻？'],
  ['c1', '門檻要降。'],
  ['c2', '門檻不能降。'],
  ['mod', '背景說明。'],
];
const units: LinkUnit[] = spec.map(([speaker, text], i) => ({ id: `s${i}`, speaker, text, cue: i }));
const acts: Record<string, string> = { s0: 'procedural', s6: 'question', s9: 'context' };
const index = linkIndex({ units, hostActOf: (id) => acts[id] });

test('the request: system prompt, the transcript, a limit on reasoning, no temperature', () => {
  const m = buildPointMessages('s1|甲|你好');
  assert.equal(m[0].content, POINT_SYSTEM);
  assert.equal(m[1].content, '整場辯論的逐字稿：\n\ns1|甲|你好');
  assert.deepEqual(POINT_REQUEST, { temperature: null, extra: { max_tokens: 40000, reasoning: { max_tokens: 12000 }, usage: { include: true } } });
  assert.match(POINT_SYSTEM, /每個子題是一個討論點/);
  assert.match(POINT_SYSTEM, /放進每一個它在談的討論點/);
});

test('valid points: ids in time order of the first unit, units in time order, a unit can be in two points', () => {
  const r = validatePoints({ points: [{ title: '都更的門檻', units: ['s8', 's6', 's7'] }, { title: '松山機場', units: ['s2', 's4'] }, { title: '營養午餐', units: ['s1', 's3', 's4', 's3'] }] }, index);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.points, [
    { id: 'p1', title: '營養午餐', units: ['s1', 's3', 's4'] },
    { id: 'p2', title: '松山機場', units: ['s2', 's4'] },
    { id: 'p3', title: '都更的門檻', units: ['s6', 's7', 's8'] },
  ]);
});

test('each check rule: unknown and skipped units, host units that are not questions, no title, too small, one speaker', () => {
  assert.deepEqual(validatePoints({}, index), { points: [], errors: ['沒有 points 陣列'] });
  const r = validatePoints(
    {
      points: [
        { title: '午餐', units: ['s1', 's3', 's99', 's5', 's0', 's9'] }, // 不存在、略過、程序、背景：拿掉，其他留著
        { title: '', units: ['s2', 's4'] },
        { title: '只有一個人', units: ['s1', 's2'] },
        { title: '只有一個單位', units: ['s7'] },
        { title: '拿掉之後太小', units: ['s7', 's99'] },
        { title: '沒有陣列' },
        { title: `${'長'.repeat(30)}`, units: ['s7', 's8'] },
      ],
    },
    index
  );
  assert.deepEqual(r.points.map((p) => [p.id, p.title, p.units]), [['p1', '午餐', ['s1', 's3']], ['p2', '長'.repeat(20), ['s7', 's8']]]);
  assert.deepEqual(r.errors, [
    '第 1 個討論點的 s99 不存在',
    '第 1 個討論點的 s5 不存在',
    '第 1 個討論點的 s0 是主持人或媒體的單位，但不是提問',
    '第 1 個討論點的 s9 是主持人或媒體的單位，但不是提問',
    '第 2 個討論點沒有標題',
    '第 3 個討論點「只有一個人」要有兩個單位以上、兩位說話者以上',
    '第 4 個討論點「只有一個單位」要有兩個單位以上、兩位說話者以上',
    '第 5 個討論點的 s99 不存在',
    '第 6 個討論點沒有 units 陣列',
  ]);
});

const fakeChat = (answers: string[]) => {
  const calls: Parameters<LinkChatFn>[] = [];
  const chatFn: LinkChatFn = async (messages, opts) => {
    calls.push([messages, opts]);
    return { content: answers[calls.length - 1], usage: { cost: 0.01 } } as never;
  };
  return { calls, chatFn };
};
const good = JSON.stringify({ points: [{ title: '營養午餐', units: ['s1', 's3'] }] });

test('a valid answer needs one request; the cost is returned', async () => {
  const { calls, chatFn } = fakeChat([good]);
  const r = await findPoints('T', index, { chatFn, model: 'm' });
  assert.deepEqual(r, { points: [{ id: 'p1', title: '營養午餐', units: ['s1', 's3'] }], errors: [], requests: 1, cost: 0.01 });
  assert.equal(calls[0][1].model, 'm');
  assert.equal(calls[0][1].temperature, null);
  assert.deepEqual(calls[0][1].extra, POINT_REQUEST.extra);
});

test('a wrong answer is asked once more with the reasons; then the valid parts are kept and the costs are summed', async () => {
  const bad = JSON.stringify({ points: [{ title: '營養午餐', units: ['s1', 's3', 's99'] }, { title: '松山機場', units: ['s2', 's4'] }] });
  const { calls, chatFn } = fakeChat([bad, bad]);
  const r = await findPoints('T', index, { chatFn });
  assert.equal(r.requests, 2);
  assert.equal(r.cost, 0.02);
  assert.deepEqual(r.points.map((p) => p.units), [['s1', 's3'], ['s2', 's4']]);
  assert.deepEqual(r.errors, ['第 1 個討論點的 s99 不存在']);
  const retry = calls[1][0];
  assert.equal(retry.length, 4);
  assert.equal(retry[2].content, bad);
  assert.match(String(retry[3].content), /第 1 個討論點的 s99 不存在/);

  const fixed = fakeChat([bad, good]);
  assert.deepEqual((await findPoints('T', index, { chatFn: fixed.chatFn })).errors, []);
});

test('an answer that is not JSON twice fails the pass; an abort stops before a request', async () => {
  const { chatFn } = fakeChat(['抱歉', '還是抱歉']);
  await assert.rejects(findPoints('T', index, { chatFn }), (e) => e instanceof SpeakerError && /討論點/.test(e.message));
  // 第一次可以用、重問的不是 JSON：留第一次通過的部分
  const half = fakeChat([JSON.stringify({ points: [{ title: '午餐', units: ['s1', 's3', 's99'] }] }), '壞掉']);
  assert.deepEqual((await findPoints('T', index, { chatFn: half.chatFn })).points.map((p) => p.units), [['s1', 's3']]);
  const ac = new AbortController();
  ac.abort();
  const never = fakeChat([good]);
  await assert.rejects(findPoints('T', index, { chatFn: never.chatFn, signal: ac.signal }), /已取消/);
  assert.equal(never.calls.length, 0);
});

test('mock points: the units that the links connect are one point, titled with the first words of the first unit', () => {
  const list = units.filter((u) => u.speaker !== 'trimmed').map((u, idx) => ({ ...u, idx }));
  const parent: Record<string, string> = { s3: 's1', s4: 's3', s8: 's7' };
  assert.deepEqual(mockPoints(list, (id) => parent[id]), [
    { id: 'p1', title: '營養午餐要改善。', units: ['s1', 's3', 's4'] },
    { id: 'p2', title: '門檻要降。', units: ['s7', 's8'] },
  ]);
});
