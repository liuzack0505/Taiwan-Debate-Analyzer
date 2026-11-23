// 討論點（src/lib/server/discussion-points.ts）：依議題分討論點（分析用的：給模型的線、檢查、重問一次、沒放進去的單位、只有一個單位的線、補上被回應的話）；
// 討論線的標題（分析不再用，函式還在）：給模型的討論線、請求、檢查、重問一次、沒有標題時用開頭的字、沒有模型時的討論線
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildPointMessages, cutTitle, finishPoints, issueInput, issuePoints, ISSUE_REQUEST, ISSUE_SYSTEM, plainPoints, pointInput, POINT_REQUEST, POINT_SYSTEM, POINT_TITLE_MAX, titlePoints, validateIssues, validateTitles, withContext } from '../src/lib/server/discussion-points.ts';
import type { ChatFn } from '../src/lib/server/exchanges.ts';
import { SpeakerError } from '../src/lib/server/speakers.ts';
import { exchangeView } from '../src/lib/shared/exchanges.ts';
import type { Sentence, UnitLink } from '../src/lib/shared/types.ts';

const re = (...to: string[]): UnitLink => ({ replies: to.map((unit) => ({ unit, spans: [] })) });
// other s0 問兩件事、c1 s1（午餐）s2（機場）、c2 s3（兩件事）、c1 s4 攻擊、c2 s5 回應、c1 s6 反應、c1 s7 沒人回應的問題、mod s8
const spec: [string, string, UnitLink][] = [
  ['other', '請問營養午餐和松山機場？', { asks: true }],
  ['c1', '午餐要改善。', re('s0')],
  ['c1', '機場要遷。', re('s0')],
  ['c2', '午餐有做，機場不能遷。', re('s0')],
  ['c1', '你的午餐政策失敗。', {}],
  ['c2', '沒有失敗。', re('s4')],
  ['c1', '就是失敗。', re('s5')],
  ['c1', '都更的門檻你要怎麼辦，請你說清楚？', { asks: true }],
  ['mod', '謝謝兩位。', {}],
];
const units: Sentence[] = spec.map(([speaker, text], i) => ({ id: `s${i}`, idx: i, speaker, text, cue: i, start: i, end: i + 1 }));
const view = exchangeView(units, new Map(spec.map(([, , l], i) => [`s${i}`, l])));
const tracks = view.tracks();
const name = (s: string) => ({ c1: '甲', c2: '乙', other: '媒體提問人', mod: '主持人' })[s] ?? s;
const good = { titles: { t1: '營養午餐和松山機場', t2: '午餐政策有沒有失敗' } };
const answer = (...contents: unknown[]): { chatFn: ChatFn; calls: Parameters<ChatFn>[] } => {
  const calls: Parameters<ChatFn>[] = [];
  let n = 0;
  return { calls, chatFn: async (...a) => (calls.push(a), { content: typeof contents[n] === 'string' ? (contents[n++] as string) : JSON.stringify(contents[n++]), usage: { cost: 0.01 } }) };
};

test('the tracks of the fixture: two with replies and a question nobody answered', () => {
  assert.deepEqual(tracks, [['s0', 's1', 's2', 's3'], ['s4', 's5', 's6'], ['s7']]);
});

test('the input lists each track under its name with the speaker and the text of its units; a long unit is cut to its start and end', () => {
  const text = pointInput(tracks.slice(0, 2), units, name);
  assert.equal(text, '# 線 t1\n媒體提問人|請問營養午餐和松山機場？\n甲|午餐要改善。\n甲|機場要遷。\n乙|午餐有做，機場不能遷。\n\n# 線 t2\n甲|你的午餐政策失敗。\n乙|沒有失敗。\n甲|就是失敗。');
  const long = [{ id: 'a', speaker: 'c1', text: `${'頭'.repeat(250)}\n${'尾'.repeat(250)}` }, { id: 'b', speaker: 'c2', text: '短\n的。' }];
  assert.equal(pointInput([['a', 'b']], long, name), `# 線 t1\n甲|${'頭'.repeat(200)}……${'尾'.repeat(200)}\n乙|短 的。`);
});

test('the request: system prompt, the tracks, a limit on reasoning, no temperature', () => {
  const m = buildPointMessages('# 線 t1');
  assert.equal(m[0].content, POINT_SYSTEM);
  assert.equal(m[1].content, '這場辯論的討論線：\n\n# 線 t1');
  assert.deepEqual(POINT_REQUEST, { temperature: null, extra: { max_tokens: 12000, reasoning: { max_tokens: 4000 }, usage: { include: true } } });
  assert.match(POINT_SYSTEM, /"titles"/);
});

test('each check rule: no titles object, a track with no title, a title that is not text; a title is trimmed and cut to the limit', () => {
  for (const bad of [null, {}, { titles: 'x' }, { titles: ['午餐'] }]) assert.deepEqual(validateTitles(bad, 2), { titles: [null, null], errors: ['沒有 titles 物件'] });
  const r = validateTitles({ titles: { t1: '  營養\n午餐  ', t2: '長'.repeat(30), t3: 5, t4: '  ', t9: '多的' } }, 5);
  assert.deepEqual(r.titles, ['營養 午餐', '長'.repeat(POINT_TITLE_MAX), null, null, null]);
  assert.deepEqual(r.errors, ['線 t3 沒有標題', '線 t4 沒有標題', '線 t5 沒有標題']);
  assert.deepEqual(validateTitles(good, 2), { titles: ['營養午餐和松山機場', '午餐政策有沒有失敗'], errors: [] });
});

test('the saved points: one for each track in order, numbered from p1; a track with no title gets the first words of its first unit', () => {
  const made = finishPoints(tracks, (t) => (t[0] === 's0' ? '午餐和機場' : t[0] === 's4' ? '' : null), units);
  assert.deepEqual(made, [
    { id: 'p1', title: '午餐和機場', units: ['s0', 's1', 's2', 's3'] },
    { id: 'p2', title: '你的午餐政策失敗。', units: ['s4', 's5', 's6'] },
    { id: 'p3', title: '都更的門檻你要怎麼辦，請你說清…', units: ['s7'] }, // 開頭的 15 個字
  ]);
  assert.notEqual(made[0].units, tracks[0]); // 存的是複本
  assert.deepEqual(plainPoints(tracks, units).map((p) => p.title), ['請問營養午餐和松山機場？', '你的午餐政策失敗。', '都更的門檻你要怎麼辦，請你說清…']);
  assert.deepEqual(plainPoints([], units), []);
});

test('no track, or only tracks of one unit: no request; the title is the first words', async () => {
  const { chatFn, calls } = answer(good);
  assert.deepEqual(await titlePoints([], units, name, { chatFn, model: 'm' }), { points: [], errors: [], requests: 0, cost: 0 });
  assert.deepEqual(await titlePoints([['s7']], units, name, { chatFn, model: 'm' }), { points: [{ id: 'p1', title: '都更的門檻你要怎麼辦，請你說清…', units: ['s7'] }], errors: [], requests: 0, cost: 0 });
  assert.equal(calls.length, 0);
});

test('one request when the answer passes; the model and the request options are sent; a track of one unit is not sent', async () => {
  const { chatFn, calls } = answer(good);
  const r = await titlePoints(tracks, units, name, { chatFn, model: 'x/y' });
  assert.deepEqual(r, {
    points: [
      { id: 'p1', title: '營養午餐和松山機場', units: ['s0', 's1', 's2', 's3'] },
      { id: 'p2', title: '午餐政策有沒有失敗', units: ['s4', 's5', 's6'] },
      { id: 'p3', title: '都更的門檻你要怎麼辦，請你說清…', units: ['s7'] },
    ],
    errors: [],
    requests: 1,
    cost: 0.01,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].model, 'x/y');
  assert.equal(calls[0][1].temperature, null);
  assert.deepEqual(calls[0][1].extra, POINT_REQUEST.extra);
  assert.equal(calls[0][0][1].content, `這場辯論的討論線：\n\n${pointInput(tracks.slice(0, 2), units, name)}`);
  assert.ok(!String(calls[0][0][1].content).includes('都更'));
});

test('the names in the request are t1, t2… in the order of the tracks that are sent, not of all tracks', async () => {
  const { chatFn, calls } = answer({ titles: { t1: '午餐政策', t2: '不存在的線' } });
  const r = await titlePoints([['s7'], ['s4', 's5', 's6']], units, name, { chatFn, model: 'm' });
  assert.match(String(calls[0][0][1].content), /^這場辯論的討論線：\n\n# 線 t1\n甲\|你的午餐政策失敗。/);
  assert.deepEqual(r.points.map((p) => [p.id, p.title]), [['p1', '都更的門檻你要怎麼辦，請你說清…'], ['p2', '午餐政策']]);
  assert.deepEqual(r.errors, []);
});

test('a failed check is asked once more with the reasons; a track that still has no title gets the first words of its first unit', async () => {
  const bad = { titles: { t1: '午餐和機場' } };
  const { chatFn, calls } = answer(bad, bad);
  const r = await titlePoints(tracks, units, name, { chatFn, model: 'm' });
  assert.equal(r.requests, 2);
  assert.equal(r.cost, 0.02);
  assert.deepEqual(calls[1][0].at(-2), { role: 'assistant', content: JSON.stringify(bad) });
  assert.match(String(calls[1][0].at(-1)!.content), /這個回答有問題[\s\S]*線 t2 沒有標題/);
  assert.deepEqual(r.errors, ['線 t2 沒有標題']);
  assert.deepEqual(r.points.map((p) => p.title), ['午餐和機場', '你的午餐政策失敗。', '都更的門檻你要怎麼辦，請你說清…']);
  const fixed = await titlePoints(tracks, units, name, { chatFn: answer(bad, good).chatFn, model: 'm' });
  assert.deepEqual([fixed.requests, fixed.errors, fixed.points[1].title], [2, [], '午餐政策有沒有失敗']);
});

test('an answer that is not JSON twice fails the pass; a worse second answer keeps the first; a cancel stops before the request', async () => {
  await assert.rejects(titlePoints(tracks, units, name, { chatFn: answer('不是 JSON', '還是不是').chatFn, model: 'm' }), SpeakerError);
  // 是 JSON、但兩次都沒有 titles 物件：不失敗，每條線都用開頭的字
  const none = await titlePoints(tracks, units, name, { chatFn: answer({ nothing: true }, { titles: [] }).chatFn, model: 'm' });
  assert.deepEqual([none.requests, none.errors, none.points.map((p) => p.title)], [2, ['沒有 titles 物件'], plainPoints(tracks, units).map((p) => p.title)]);
  const partial = { titles: { t2: '午餐政策' } };
  for (const second of [{ nothing: true }, '壞掉']) {
    const r = await titlePoints(tracks, units, name, { chatFn: answer(partial, second).chatFn, model: 'm' });
    assert.deepEqual(r.points.map((p) => p.title).slice(0, 2), ['請問營養午餐和松山機場？', '午餐政策'], JSON.stringify(second));
    assert.equal(r.requests, 2);
  }
  const late = await titlePoints(tracks, units, name, { chatFn: answer('不是 JSON', good).chatFn, model: 'm' });
  assert.deepEqual([late.errors, late.points[0].title], [[], '營養午餐和松山機場']);
  const ac = new AbortController();
  ac.abort();
  const { chatFn, calls } = answer(good);
  await assert.rejects(titlePoints(tracks, units, name, { chatFn, signal: ac.signal, model: 'm' }), SpeakerError);
  assert.equal(calls.length, 0);
});

// ---- 依議題分討論點 ----

const LAST = '都更的門檻你要怎麼辦，請你說清…';
const issues = { points: [{ title: '營養午餐', units: ['s0', 's1', 's3'] }, { title: '松山機場', units: ['s0', 's2', 's3'] }, { title: '午餐政策有沒有失敗', units: ['s4', 's5', 's6'] }, { title: '都更的門檻', units: ['s7'] }] };
const issue = (t: string[][], chatFn: ChatFn, more: { signal?: AbortSignal; retries?: number } = {}) => issuePoints(t, units, name, view.pointsAt, { chatFn, model: 'm', ...more });

test('the issue input: each track under a heading, each unit with its id, speaker, text and the units it replies to; a target in another track is marked; a long unit is cut', () => {
  assert.equal(
    issueInput(tracks.slice(0, 2), units, name, view.pointsAt),
    '# 線\ns0 媒體提問人｜請問營養午餐和松山機場？\ns1 甲｜午餐要改善。（→ s0）\ns2 甲｜機場要遷。（→ s0）\ns3 乙｜午餐有做，機場不能遷。（→ s0）\n\n# 線\ns4 甲｜你的午餐政策失敗。\ns5 乙｜沒有失敗。（→ s4）\ns6 甲｜就是失敗。（→ s5）',
  );
  assert.equal(issueInput([['s5', 's6']], units, name, view.pointsAt), '# 線\ns5 乙｜沒有失敗。（→ s4，在別條線）\ns6 甲｜就是失敗。（→ s5）');
  assert.equal(issueInput([['a', 'b']], [{ id: 'a', speaker: 'c1', text: `${'頭'.repeat(250)}\n${'尾'.repeat(250)}` }, { id: 'b', speaker: 'c2', text: '短\n的。' }], name, (id) => (id === 'b' ? ['a', 'z'] : [])), `# 線\na 甲｜${'頭'.repeat(200)}……${'尾'.repeat(200)}\nb 乙｜短 的。（→ a、z，在別條線）`);
  assert.equal(issueInput([], units, name, view.pointsAt), '');
});

test('the issue request options and prompt: a larger limit than the title request, the answer shape with points and units', () => {
  assert.deepEqual(ISSUE_REQUEST, { temperature: null, extra: { max_tokens: 24000, reasoning: { max_tokens: 8000 }, usage: { include: true } } });
  assert.match(ISSUE_SYSTEM, /\{"points":\[\{"title":"…","units":\["s12"/);
  assert.match(ISSUE_SYSTEM, /每個單位至少要在一個討論點裡/);
  assert.match(ISSUE_SYSTEM, /只有一個單位的線是沒有人回答的問題或指控/);
});

test('each issue check rule: no points array, an unknown unit, no title, a point with no known unit, a unit in no point; a unit may be in two points; a title is trimmed and cut', () => {
  const sent = new Set(['s0', 's1', 's2']);
  for (const bad of [null, {}, { points: 'x' }, { points: { title: '午餐', units: ['s0'] } }]) assert.deepEqual(validateIssues(bad, sent), { points: [], missing: ['s0', 's1', 's2'], errors: ['沒有 points 陣列'] });
  assert.deepEqual(validateIssues({ points: [{ title: '午餐', units: ['s0', 's1'] }, { title: '機場', units: ['s0', 's2'] }] }, sent), { points: [{ title: '午餐', units: ['s0', 's1'] }, { title: '機場', units: ['s0', 's2'] }], missing: [], errors: [] });
  const r = validateIssues(
    {
      points: [
        { title: '  營養\n午餐  ', units: ['s0', 's0', 's9', 5, 's8'] }, // 重複的只算一次；不認得的、不是文字的不留
        { title: '長'.repeat(30), units: ['s1'] },
        { title: 7, units: ['s1'] }, // 沒有標題：討論點留著，標題是空的
        { title: '沒有單位', units: ['s7'] }, // 沒有認得的單位：不留
        { title: '不是陣列', units: 's0' },
        null,
      ],
    },
    sent,
  );
  assert.deepEqual(r.points, [{ title: '營養 午餐', units: ['s0'] }, { title: '長'.repeat(POINT_TITLE_MAX), units: ['s1'] }, { title: '', units: ['s1'] }]);
  assert.deepEqual(r.missing, ['s2']);
  assert.deepEqual(r.errors, ['第 1 個討論點有不認得的單位：s9、s8', '第 3 個討論點沒有標題', '第 4 個討論點有不認得的單位：s7', '第 6 個討論點沒有標題', '這些單位不在任何討論點裡：s2']);
  assert.deepEqual(validateIssues({ points: [] }, sent), { points: [], missing: ['s0', 's1', 's2'], errors: ['這些單位不在任何討論點裡：s0、s1、s2'] });
});

test('issue points, no track: no request; only tracks of one unit: one request with those tracks, each point has the title from the model', async () => {
  const none = answer(issues);
  assert.deepEqual(await issue([], none.chatFn), { points: [], errors: [], requests: 0, cost: 0 });
  assert.equal(none.calls.length, 0);
  const { chatFn, calls } = answer({ points: [{ title: '都更的門檻', units: ['s7'] }, { title: '午餐政策失敗', units: ['s4'] }] });
  assert.deepEqual(await issue([['s7'], ['s4']], chatFn), { points: [{ id: 'p1', title: '午餐政策失敗', units: ['s4'] }, { id: 'p2', title: '都更的門檻', units: ['s7'] }], errors: [], requests: 1, cost: 0.01 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0][1].content, '這場辯論的線：\n\n# 線\ns7 甲｜都更的門檻你要怎麼辦，請你說清楚？\n\n# 線\ns4 甲｜你的午餐政策失敗。');
});

test('issue points, an answer that passes: one request with the model and the options; a unit can be in two points; a track of one unit is sent too and can be its own point; the points are in time order', async () => {
  const { chatFn, calls } = answer(issues);
  const r = await issuePoints(tracks, units, name, view.pointsAt, { chatFn, model: 'x/y' });
  assert.deepEqual(r, {
    points: [
      { id: 'p1', title: '營養午餐', units: ['s0', 's1', 's3'] },
      { id: 'p2', title: '松山機場', units: ['s0', 's2', 's3'] },
      { id: 'p3', title: '午餐政策有沒有失敗', units: ['s4', 's5', 's6'] },
      { id: 'p4', title: '都更的門檻', units: ['s7'] },
    ],
    errors: [],
    requests: 1,
    cost: 0.01,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].model, 'x/y');
  assert.equal(calls[0][1].temperature, null);
  assert.deepEqual(calls[0][1].extra, ISSUE_REQUEST.extra);
  assert.deepEqual(calls[0][0], [{ role: 'system', content: ISSUE_SYSTEM }, { role: 'user', content: `這場辯論的線：\n\n${issueInput(tracks, units, name, view.pointsAt)}` }]);
  assert.ok(String(calls[0][0][1].content).endsWith('\n\n# 線\ns7 甲｜都更的門檻你要怎麼辦，請你說清楚？'));
  // 模型給的順序和單位的順序不用對：依時間排，編號照排好的順序；一個單位的線排在它的時間
  const mixed = await issue([['s7'], ...tracks.slice(0, 2)], answer({ points: [{ title: '都更', units: ['s7'] }, { title: '失敗', units: ['s6', 's4', 's5'] }, { title: '午餐和機場', units: ['s3', 's2', 's0', 's1'] }] }).chatFn);
  assert.deepEqual(mixed.points, [{ id: 'p1', title: '午餐和機場', units: ['s0', 's1', 's2', 's3'] }, { id: 'p2', title: '失敗', units: ['s4', 's5', 's6'] }, { id: 'p3', title: '都更', units: ['s7'] }]);
  assert.deepEqual([mixed.requests, mixed.errors], [1, []]);
});

test('issue points, a failed check: asked once more with the answer and the reasons; a second answer that passes is used', async () => {
  const bad = { points: [{ title: '營養午餐', units: ['s0', 's1', 's3'] }, { title: '午餐政策有沒有失敗', units: ['s4', 's5', 's99'] }] };
  const { chatFn, calls } = answer(bad, issues);
  const r = await issue(tracks, chatFn);
  assert.deepEqual([r.requests, r.cost, r.errors], [2, 0.02, []]);
  assert.deepEqual(r.points.map((p) => p.units), [['s0', 's1', 's3'], ['s0', 's2', 's3'], ['s4', 's5', 's6'], ['s7']]);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1][0].slice(0, 2), calls[0][0]);
  assert.deepEqual(calls[1][0][2], { role: 'assistant', content: JSON.stringify(bad) });
  assert.equal(calls[1][0][3].content, '這個回答有問題，請修正後重新輸出完整的 JSON：\n第 2 個討論點有不認得的單位：s99\n這些單位不在任何討論點裡：s2、s6、s7');
  // retries 0：不重問
  const once = answer(bad, issues);
  assert.equal((await issue(tracks, once.chatFn, { retries: 0 })).requests, 1);
  assert.equal(once.calls.length, 1);
});

test('issue points, units the model left out twice: a unit goes to the point of a unit it replies to or of a unit that replies to it; units with no such neighbour (a one-unit track too) are a leftover point for each track, its title is the first words', async () => {
  // s2 回應 s0（在「營養午餐」裡）；s4 被 s5 回應（在「失敗」裡）
  const near = { points: [{ title: '營養午餐', units: ['s0', 's1', 's3'] }, { title: '失敗', units: ['s5', 's6'] }] };
  const a = await issue(tracks, answer(near, near).chatFn);
  assert.deepEqual(a.points, [{ id: 'p1', title: '營養午餐', units: ['s0', 's1', 's2', 's3'] }, { id: 'p2', title: '失敗', units: ['s4', 's5', 's6'] }, { id: 'p3', title: LAST, units: ['s7'] }]);
  assert.deepEqual([a.requests, a.errors], [2, ['這些單位不在任何討論點裡：s2、s4、s7']]); // 還是記下沒通過的原因；s7（一個單位的線）沒有回應也沒有人回應：自己是一個討論點
  // 整條線都沒放進去：這條線剩下的單位自己是一個討論點，標題是開頭的字
  const part = { points: [{ title: '營養午餐', units: ['s0', 's1', 's2', 's3'] }] };
  const b = await issue(tracks, answer(part, part).chatFn);
  assert.deepEqual(b.points, [{ id: 'p1', title: '營養午餐', units: ['s0', 's1', 's2', 's3'] }, { id: 'p2', title: '你的午餐政策失敗。', units: ['s4', 's5', 's6'] }, { id: 'p3', title: LAST, units: ['s7'] }]);
  assert.deepEqual(b.errors, ['這些單位不在任何討論點裡：s4、s5、s6、s7']);
  // 兩條線都有剩下的：每條線一個
  const loose: [string, string, UnitLink][] = [['c1', '第一題？', { asks: true }], ['c1', '第二題？', { asks: true }], ['c2', '答第二題。', re('s1')], ['c1', '第三題？', { asks: true }], ['c1', '第四題？', { asks: true }], ['c2', '答第四題。', re('s4')], ['c1', '第五題？', { asks: true }], ['c2', '答第五題。', re('s6')]];
  const lu: Sentence[] = loose.map(([speaker, text], i) => ({ id: `s${i}`, idx: i, speaker, text, cue: i, start: i, end: i + 1 }));
  const lv = exchangeView(lu, new Map(loose.map(([, , l], i) => [`s${i}`, l])));
  assert.deepEqual(lv.tracks(), [['s0'], ['s1', 's2'], ['s3'], ['s4', 's5'], ['s6', 's7']]);
  const only = { points: [{ title: '第五題', units: ['s6', 's7'] }] };
  const c = await issuePoints(lv.tracks(), lu, name, lv.pointsAt, { chatFn: answer(only, only).chatFn, model: 'm' });
  assert.deepEqual(c.points.map((p) => [p.id, p.title, p.units]), [['p1', '第一題？', ['s0']], ['p2', '第二題？', ['s1', 's2']], ['p3', '第三題？', ['s3']], ['p4', '第四題？', ['s4', 's5']], ['p5', '第五題', ['s6', 's7']]]);
});

test('issue points: a point whose unit replies to nothing inside it also gets the units that unit replies to', async () => {
  // 模型把 s2、s3 放進「松山機場」，沒有放它們回應的 s0；「失敗」只有 s6，它回應的 s5 補進來（s5 回應的 s4 不補）
  const r = await issue(tracks, answer({ points: [{ title: '營養午餐', units: ['s0', 's1'] }, { title: '松山機場', units: ['s2', 's3'] }, { title: '失敗', units: ['s6'] }, { title: '開頭', units: ['s4', 's5'] }, { title: '都更', units: ['s7'] }] }).chatFn);
  assert.deepEqual(r.points, [
    { id: 'p1', title: '營養午餐', units: ['s0', 's1'] },
    { id: 'p2', title: '松山機場', units: ['s0', 's2', 's3'] },
    { id: 'p3', title: '開頭', units: ['s4', 's5'] },
    { id: 'p4', title: '失敗', units: ['s5', 's6'] },
    { id: 'p5', title: '都更', units: ['s7'] },
  ]);
  assert.deepEqual([r.requests, r.errors], [1, []]);
});

test('issue points: the answer with fewer units left out is kept; an answer that is not JSON twice, or has no usable point, fails the pass; a cancel stops before the request', async () => {
  const one = { points: [{ title: '營養午餐', units: ['s0', 's1', 's2', 's3'] }, { title: '失敗', units: ['s4', 's5'] }] }; // 少了 s6、s7
  const three = { points: [{ title: '比較差', units: ['s0', 's1', 's2', 's3'] }] }; // 少了 s4、s5、s6、s7
  for (const second of [three, { nothing: true }, '壞掉']) {
    const r = await issue(tracks, answer(one, second).chatFn);
    assert.deepEqual(r.points.map((p) => [p.title, p.units]), [['營養午餐', ['s0', 's1', 's2', 's3']], ['失敗', ['s4', 's5', 's6']], [LAST, ['s7']]], JSON.stringify(second));
    assert.deepEqual([r.requests, r.errors], [2, ['這些單位不在任何討論點裡：s6、s7']]);
  }
  // 第二個回答比較好（或一樣）：用第二個
  const better = await issue(tracks, answer(three, one).chatFn);
  assert.deepEqual(better.points.map((p) => p.title), ['營養午餐', '失敗', LAST]);
  const late = await issue(tracks, answer('不是 JSON', issues).chatFn);
  assert.deepEqual([late.requests, late.errors, late.points.length], [2, [], 4]);
  await assert.rejects(issue(tracks, answer('不是 JSON', '還是不是').chatFn), (e: Error) => e instanceof SpeakerError && /整理討論點時，模型的輸出無法使用：不是 JSON/.test(e.message));
  await assert.rejects(issue(tracks, answer({ nothing: true }, { points: [] }).chatFn), SpeakerError);
  await assert.rejects(issue(tracks, answer({ points: [{ title: '都不認得', units: ['s99'] }] }, { points: [{ title: '都不認得', units: ['s98'] }] }).chatFn), SpeakerError);
  const ac = new AbortController();
  ac.abort();
  const { chatFn, calls } = answer(issues);
  await assert.rejects(issue(tracks, chatFn, { signal: ac.signal }), (e: Error) => e instanceof SpeakerError && e.message === '已取消');
  assert.equal(calls.length, 0);
});

test('issue points: a one-unit track is in the request and the model can put its unit into another point; then it is not a point of its own', async () => {
  const { chatFn, calls } = answer({ points: [{ title: '營養午餐', units: ['s0', 's1', 's3'] }, { title: '松山機場', units: ['s0', 's2', 's3'] }, { title: '午餐政策和都更', units: ['s4', 's5', 's6', 's7'] }] });
  const r = await issue(tracks, chatFn);
  assert.match(String(calls[0][0][1].content), /\n\n# 線\ns7 甲｜都更的門檻你要怎麼辦，請你說清楚？$/);
  assert.deepEqual(r.points, [
    { id: 'p1', title: '營養午餐', units: ['s0', 's1', 's3'] },
    { id: 'p2', title: '松山機場', units: ['s0', 's2', 's3'] },
    { id: 'p3', title: '午餐政策和都更', units: ['s4', 's5', 's6', 's7'] },
  ]);
  assert.deepEqual([r.requests, r.errors], [1, []]);
});

test('issue points: a point whose units are all inside another point is dropped (also when the reply context made it so); of two points with the same units the later one is dropped', async () => {
  const r = await issue(
    tracks,
    answer({
      points: [
        { title: '午餐要改善', units: ['s1'] }, // 補上 s1 回應的 s0 之後是 s0、s1：都在「營養午餐」裡，在它前面也不留
        { title: '營養午餐', units: ['s0', 's1', 's3'] },
        { title: '松山機場', units: ['s0', 's2', 's3'] }, // 和「營養午餐」有一樣的單位，但是有自己的 s2：留著
        { title: '午餐政策有沒有失敗', units: ['s4', 's5', 's6'] },
        { title: '失敗（重複）', units: ['s6', 's5', 's4'] }, // 一樣的單位：後面的不留
        { title: '只有反應', units: ['s6'] }, // 補上 s5 之後是 s5、s6：不留
        { title: '都更的門檻', units: ['s7'] },
      ],
    }).chatFn,
  );
  assert.deepEqual(r.points, [
    { id: 'p1', title: '營養午餐', units: ['s0', 's1', 's3'] },
    { id: 'p2', title: '松山機場', units: ['s0', 's2', 's3'] },
    { id: 'p3', title: '午餐政策有沒有失敗', units: ['s4', 's5', 's6'] },
    { id: 'p4', title: '都更的門檻', units: ['s7'] },
  ]);
  assert.deepEqual([r.requests, r.errors], [1, []]);
  // 一樣的單位：留前面的（模型給的順序），不看標題
  const same = await issue([['s4', 's5', 's6']], answer({ points: [{ title: '第二個', units: ['s4', 's5', 's6'] }, { title: '第一個', units: ['s4', 's5', 's6'] }] }).chatFn);
  assert.deepEqual(same.points, [{ id: 'p1', title: '第二個', units: ['s4', 's5', 's6'] }]);
});

test('cut title: white space collapsed and trimmed; cut to the limit; a cut inside an open full-width bracket also removes the open bracket part', () => {
  assert.equal(cutTitle('  營養\n午餐   政策 '), '營養 午餐 政策');
  assert.equal(cutTitle(''), '');
  assert.equal(cutTitle('長'.repeat(POINT_TITLE_MAX)), '長'.repeat(POINT_TITLE_MAX));
  assert.equal(cutTitle('長'.repeat(POINT_TITLE_MAX + 5)), '長'.repeat(POINT_TITLE_MAX));
  const long = '民進黨任內弊案是否查清（超思購蛋、疫苗、高端）';
  assert.ok([...long].length > POINT_TITLE_MAX);
  assert.equal(cutTitle(long), '民進黨任內弊案是否查清');
  assert.equal(cutTitle('午餐政策 （營養午餐和免費午餐的經費從哪裡來的問題）'), '午餐政策'); // 括號前面的空白也拿掉
  // 括號在上限以內關起來了：只切到上限
  assert.equal(cutTitle('午餐（免費）的經費從哪裡來要不要排富還有誰來付這筆錢'), '午餐（免費）的經費從哪裡來要不要排富還有');
  // 不超過上限的標題不動，沒關的括號也留著
  assert.equal(cutTitle('弊案是否查清（超思購蛋'), '弊案是否查清（超思購蛋');
  // 用在檢查裡
  assert.deepEqual(validateIssues({ points: [{ title: long, units: ['s0'] }] }, new Set(['s0'])).points, [{ title: '民進黨任內弊案是否查清', units: ['s0'] }]);
});

test('with context: a unit with no ancestor inside the point brings in the units it replies to directly; a unit with an ancestor inside, or with no reply, brings nothing', () => {
  // a ← b ← c ← d（每個回應前一個）；e 回應 x 和 y；f 也回應 x；g 沒有回應
  const up: Record<string, string[]> = { b: ['a'], c: ['b'], d: ['c'], e: ['x', 'y'], f: ['x'] };
  const parentsOf = (id: string) => up[id] ?? [];
  assert.deepEqual(withContext(['b', 'c'], parentsOf), ['b', 'c', 'a']); // b 回應的 a 補在後面；c 回應的 b 在裡面
  assert.deepEqual(withContext(['a', 'd'], parentsOf), ['a', 'd']); // d 往上兩層是 a：有來由，中間的不補
  assert.deepEqual(withContext(['d'], parentsOf), ['d', 'c']); // 只補直接回應的，不一路補上去
  assert.deepEqual(withContext(['e', 'f', 'g'], parentsOf), ['e', 'f', 'g', 'x', 'y']); // 每個對象都補，重複的只補一次
  assert.deepEqual(withContext(['x', 'e'], parentsOf), ['x', 'e']); // 有一個對象在裡面就夠了
  assert.deepEqual(withContext(['g'], parentsOf), ['g']);
  assert.deepEqual(withContext([], parentsOf), []);
  const given = ['a', 'b'];
  assert.notEqual(withContext(given, parentsOf), given);
  assert.deepEqual(given, ['a', 'b']);
});
