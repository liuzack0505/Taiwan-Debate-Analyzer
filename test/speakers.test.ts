import assert from 'node:assert/strict';
import { test } from 'vitest';
import { applyCorrections } from '../src/lib/shared/segment.ts';
import type { ChatMessage } from '../src/lib/server/speakers.ts';
import {
  chat, identifyCandidates, marksFromSpeakers, openingCues, parseSchedule, segmentsFromMarks, speakersFromMarks, stripHonorific, suggestMarks, trimmedFlags, trimmedSeconds, validateCandidates, validateMarks,
} from '../src/lib/server/speakers.ts';

// 目標影片說明裡的時間表（原樣）
const DESC = `主持人：李進勇 主任委員
0:13 中選會主任委員李進勇委員
0:44 程序說明
第一輪
2:35 侯友宜先生
12:47 賴清德先生
22:57 柯文哲先生
第二輪
33:10 侯友宜先生
43:20 賴清德先生
53:32 柯文哲先生
第三輪
1:03:42 侯友宜先生
1:13:54 賴清德先生
1:24:06 柯文哲先生

直播預告｜12/22 副總統候選人政見發表會
https://youtube.com/live/FS751lDIqDs`;

test('parseSchedule reads M:SS and H:MM:SS lines and ignores everything else', () => {
  const s = parseSchedule(DESC);
  assert.equal(s.length, 11);
  assert.deepEqual(s[2], { seconds: 155, label: '侯友宜先生' });
  assert.deepEqual(s.at(-1), { seconds: 5046, label: '柯文哲先生' });
  assert.deepEqual(parseSchedule(''), []);
  assert.deepEqual(parseSchedule(undefined), []);
});

const N = 20;
const seg = (speaker: string, from: number, to: number, extra = {}) => ({ speaker, from, to, trimmed: false, reason: null, ...extra });

test('applyCorrections replaces text, keeps timing and original text', () => {
  const cues = [{ start: 1, end: 2, text: '李靖勇主持' }, { start: 2, end: 3, text: '沒有人名' }];
  const out = applyCorrections(cues, [{ from: '李靖勇', to: '李進勇', count: 1 }]);
  assert.deepEqual(out[0], { start: 1, end: 2, text: '李進勇主持', orig: '李靖勇主持' });
  assert.equal(out[1], cues[1]);
  assert.equal(applyCorrections(cues, []), cues);
});

// ---- 候選人（自動找出來） ----

test('stripHonorific removes titles from the end and the start but never leaves fewer than two characters', () => {
  assert.equal(stripHonorific('侯友宜先生'), '侯友宜');
  assert.equal(stripHonorific('賴清德 主席'), '賴清德');
  assert.equal(stripHonorific('李進勇 主任委員'), '李進勇');
  assert.equal(stripHonorific('市長柯文哲'), '柯文哲');
  assert.equal(stripHonorific('柯文哲'), '柯文哲');
  assert.equal(stripHonorific('王委員'), '王委員'); // 去掉「委員」只剩 1 個字，維持原樣
  assert.equal(stripHonorific('君豪'), '君豪'); // 「君」只會當後綴
  assert.equal(stripHonorific(''), '');
  assert.equal(stripHonorific(undefined), '');
});

const META = { title: '【#PLive】12/20 ｜2024大選總統候選人 首場電視政見發表會', description: DESC };
const metaText = `${META.title}\n${META.description}`;

test('validateCandidates keeps names that literally occur, in order, without titles, duplicates or invented people', () => {
  const r = validateCandidates(
    {
      candidates: [{ name: '侯友宜先生', number: 2 }, { name: '賴清德', number: null }, { name: '柯文哲' }, { name: '馬英九' }, { name: '侯友宜' }, { name: '李進勇' }, { name: 'x' }],
      moderator: '李進勇 主任委員',
    },
    { text: metaText }
  );
  assert.deepEqual(r.candidates, [
    { id: 'c1', number: null, name: '侯友宜' }, // 說明裡沒寫「2號」，號次不採用
    { id: 'c2', number: null, name: '賴清德' },
    { id: 'c3', number: null, name: '柯文哲' },
  ]);
  assert.equal(r.moderator, '李進勇'); // 主持人不算候選人
});

test('validateCandidates uses a ballot number only when the text states it, caps the count and tolerates junk', () => {
  const text = '1號 林志明 2號 陳美玲 3號 張建國';
  const r = validateCandidates({ candidates: [{ name: '林志明', number: 1 }, { name: '陳美玲', number: 5 }, { name: '張建國', number: '3' }] }, { text });
  assert.deepEqual(r.candidates.map((c) => c.number), [1, null, 3]);
  const many = validateCandidates({ candidates: Array.from({ length: 20 }, (_, i) => ({ name: `候選${'甲乙丙丁戊己庚辛壬癸'[i % 10]}${i}` })) }, { text: Array.from({ length: 20 }, (_, i) => `候選${'甲乙丙丁戊己庚辛壬癸'[i % 10]}${i}`).join(' ') });
  assert.equal(many.candidates.length, 12);
  assert.deepEqual(validateCandidates(null, { text }), { candidates: [], moderator: null });
  assert.deepEqual(validateCandidates({ candidates: 'oops', moderator: 5 }, { text }), { candidates: [], moderator: null });
});

test('openingCues takes the first eight minutes and at most 400 cues', () => {
  const cues = Array.from({ length: 1000 }, (_, i) => ({ start: 100 + i * 2, text: `t${i}` }));
  const o = openingCues(cues);
  assert.equal(o.length, 241); // 100 到 580 秒
  assert.equal(openingCues(cues, { seconds: 100000 }).length, 400);
  assert.deepEqual(openingCues([]), []);
});

const cuesWithIntro = [
  { start: 0, text: '現在向各位介紹參加政見發表會的三位候選人' },
  { start: 6, text: '第一位候選人是侯友宜先生' },
  { start: 11, text: '第二位候選人是賴清德先生' },
  { start: 16, text: '第三位候選人是柯文哲先生' },
];

test('identifyCandidates reads the title and description first and stops there when they name the candidates', async () => {
  const calls: ChatMessage[][] = [];
  const chatFn = async (messages: ChatMessage[]) => {
    calls.push(messages);
    return JSON.stringify({ candidates: [{ name: '侯友宜先生' }, { name: '賴清德' }, { name: '柯文哲' }, { name: '蔡英文' }], moderator: '李進勇' });
  };
  const stages: unknown[] = [];
  const r = await identifyCandidates({ meta: META, cues: cuesWithIntro, chatFn, onProgress: (p) => stages.push(p.stage) });
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0][1].content, /逐字稿開頭/); // 第一層沒有逐字稿
  assert.match(calls[0][1].content, /2:35 侯友宜先生/);
  assert.equal(r.tier, 1);
  assert.deepEqual(r.candidates.map((c) => c.name), ['侯友宜', '賴清德', '柯文哲']); // 蔡英文沒有出現在文字裡
  assert.equal(r.moderator, '李進勇');
  assert.deepEqual(stages, ['candidates']);
});

test('identifyCandidates falls back to the transcript opening when the metadata names nobody or there is none', async () => {
  const intro = JSON.stringify({ candidates: [{ name: '侯友宜' }, { name: '賴清德' }, { name: '柯文哲' }] });
  let calls: ChatMessage[][] = [];
  const viaMeta = async (messages: ChatMessage[]) => {
    calls.push(messages);
    return /逐字稿開頭/.test(messages[1].content) ? intro : JSON.stringify({ candidates: [] });
  };
  let r = await identifyCandidates({ meta: { title: '政見發表會', description: '' }, cues: cuesWithIntro, chatFn: viaMeta });
  assert.equal(calls.length, 2);
  assert.equal(r.tier, 2);
  assert.match(calls[1][1].content, /0:06\|第一位候選人是侯友宜先生/);
  assert.equal(r.candidates.length, 3);

  calls = [];
  r = await identifyCandidates({ meta: null, cues: cuesWithIntro, chatFn: async (m) => (calls.push(m), intro) }); // 貼上的逐字稿：沒有 meta，直接第二層
  assert.equal(calls.length, 1);
  assert.equal(r.tier, 2);
});

test('identifyCandidates fails with a clear 502 when nothing names a candidate, and retries unusable replies', async () => {
  const none = async () => JSON.stringify({ candidates: [{ name: '不存在的人' }] });
  await assert.rejects(identifyCandidates({ meta: META, cues: cuesWithIntro, chatFn: none }), (e: Error & { status?: number }) => e.status === 502 && /找不到候選人/.test(e.message));
  await assert.rejects(identifyCandidates({ meta: null, cues: [], chatFn: none }), /找不到候選人/);

  let n = 0;
  const flaky = async () => (++n < 3 ? '不是 JSON' : JSON.stringify({ candidates: [{ name: '侯友宜' }] }));
  const r = await identifyCandidates({ meta: META, cues: [], chatFn: flaky });
  assert.equal(n, 3);
  assert.equal(r.candidates.length, 1);
  n = 0;
  await assert.rejects(identifyCandidates({ meta: META, cues: [], chatFn: async () => (n++, '壞掉') }), (e: Error & { status?: number }) => e.status === 502 && /無法使用/.test(e.message));
  assert.equal(n, 3);
});

// ---- identify（模型用假的） ----

const cands = [{ id: 'c1', number: 1, name: '侯友宜' }, { id: 'c2', number: 2, name: '賴清德' }];
const mkCues = (n: number) => Array.from({ length: n }, (_, i) => ({ start: i * 2, end: i * 2 + 2, text: i === 3 ? '同友宜說話' : `第${i}段` }));

test('chat: a missing key is a clear 503 error; 429 and 5xx are retried with backoff', async () => {
  const keep = { k: process.env.OPENROUTER_API_KEY, m: process.env.OPENROUTER_MODEL };
  try {
    delete process.env.OPENROUTER_API_KEY;
    await assert.rejects(chat([]), (e: Error & { status?: number }) => e.status === 503 && /OPENROUTER_API_KEY/.test(e.message));
    process.env.OPENROUTER_API_KEY = 'test-key';
    process.env.OPENROUTER_MODEL = 'some/model';

    const replies = [{ ok: false, status: 429 }, { ok: false, status: 502 }, { ok: true, json: async () => ({ choices: [{ message: { content: '{"turns":[]}' } }] }) }];
    let calls = 0;
    const waits: number[] = [];
    const out = await chat([{ role: 'user', content: 'x' }], {
      fetchImpl: async (url, opt) => {
        assert.equal(opt.headers.Authorization, 'Bearer test-key');
        assert.equal(JSON.parse(opt.body).response_format, undefined);
        assert.equal(JSON.parse(opt.body).model, 'some/model');
        return replies[calls++];
      },
      sleepImpl: async (ms) => waits.push(ms),
    });
    assert.equal(out, '{"turns":[]}');
    assert.equal(calls, 3);
    assert.equal(waits.length, 2);

    const always429 = async () => ({ ok: false, status: 429 });
    await assert.rejects(chat([], { fetchImpl: always429, sleepImpl: async () => {} }), (e: Error & { status?: number }) => /429/.test(e.message));
    const unauthorized = async () => ({ ok: false, status: 401, text: async () => 'no' });
    await assert.rejects(chat([], { fetchImpl: unauthorized, sleepImpl: async () => {} }), /401/);
  } finally {
    for (const [k, v] of [['OPENROUTER_API_KEY', keep.k], ['OPENROUTER_MODEL', keep.m]] as [string, string | undefined][]) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
});

// ---- 講者標記（marks）----

const cueList = (n: number) => Array.from({ length: n }, (_, i) => ({ start: i * 10, end: i * 10 + 10, text: `第${i}句` }));
const cands3 = [{ id: 'c1', name: '侯友宜' }, { id: 'c2', name: '賴清德' }, { id: 'c3', name: '柯文哲' }];
const ids3 = cands3.map((c) => c.id);

test('marks: no marks is all host; a mark holds until the next one; other and skip become other', () => {
  assert.deepEqual(speakersFromMarks([], 4), ['mod', 'mod', 'mod', 'mod']);
  const marks = [{ cue: 1, speaker: 'c1' }, { cue: 3, speaker: 'mod' }, { cue: 4, speaker: 'skip' }, { cue: 5, speaker: 'other' }];
  assert.deepEqual(speakersFromMarks(marks, 7), ['mod', 'c1', 'c1', 'mod', 'other', 'other', 'other']);
});

test('segmentsFromMarks numbers turns from 1, covers every cue once, takes times from the cues and flags skipped stretches', () => {
  const cues = cueList(8);
  const marks = [{ cue: 2, speaker: 'c2' }, { cue: 5, speaker: 'skip' }, { cue: 7, speaker: 'mod' }];
  const segs = segmentsFromMarks(marks, cands3, cues);
  assert.deepEqual(segs.map((g) => [g.state, g.speaker, g.from, g.to, g.trimmed]), [
    [1, 'host', 0, 1, false], [2, 'candidate_2', 2, 4, false], [3, 'other', 5, 6, true], [4, 'host', 7, 7, false],
  ]);
  assert.deepEqual(segs[1].time, { start: 20, end: 50 });
  assert.equal(segs[2].reason, '使用者標記略過');
  assert.equal(segs[1].reason, null);
  assert.equal(trimmedSeconds(segs), 20);
  assert.deepEqual(segmentsFromMarks([], cands3, cues).map((g) => [g.speaker, g.from, g.to]), [['host', 0, 7]]);
  assert.deepEqual(segmentsFromMarks([], cands3, []), []);
});

test('validateMarks rejects out-of-range, unsorted, duplicate and unknown-speaker marks and keeps the suggested flag', () => {
  const ok = (m: unknown) => validateMarks(m, { n: 10, speakerIds: ids3 });
  assert.deepEqual(ok([{ cue: 0, speaker: 'c1', suggested: true, extra: 1 }, { cue: 4, speaker: 'skip' }]), [{ cue: 0, speaker: 'c1', suggested: true }, { cue: 4, speaker: 'skip' }]);
  assert.throws(() => ok([{ cue: 10, speaker: 'c1' }]), /不合法/);
  assert.throws(() => ok([{ cue: -1, speaker: 'c1' }]), /不合法/);
  assert.throws(() => ok([{ cue: 3, speaker: 'c1' }, { cue: 2, speaker: 'c2' }]), /由小到大/);
  assert.throws(() => ok([{ cue: 3, speaker: 'c1' }, { cue: 3, speaker: 'c2' }]), /不能重複/);
  assert.throws(() => ok([{ cue: 3, speaker: 'zzz' }]), /未知的講者/);
  assert.throws(() => ok([{ cue: 3, speaker: 'c1', suggested: 'yes' }]), /suggested/);
  assert.throws(() => ok('nope'), /陣列/);
});

test('marksFromSpeakers then speakersFromMarks gives back the speakers (trimmed cues become skip)', () => {
  const speakers = ['mod', 'mod', 'c1', 'c1', 'c1', 'mod', 'c2', 'c2', 'other', 'other'];
  assert.deepEqual(speakersFromMarks(marksFromSpeakers(speakers), 10), speakers);
  const trimmed = [false, false, false, false, false, false, false, false, true, true];
  const marks = marksFromSpeakers(speakers, trimmed);
  assert.deepEqual(marks.at(-1), { cue: 8, speaker: 'skip' });
  assert.deepEqual(speakersFromMarks(marks, 10), speakers);
  const segs = [{ from: 8, to: 9, trimmed: true }, { from: 0, to: 7, trimmed: false }];
  assert.deepEqual(trimmedFlags(segs, 10), trimmed);
});

test('suggestMarks: the long test video description gives the nine candidate turns and no host turns', () => {
  const cues = cueList(620); // 0 到 6190 秒，每 10 秒一個 cue
  const sug = suggestMarks({ description: DESC, cues, candidates: cands3, moderator: '李進勇' });
  assert.deepEqual(sug.map((m) => m.speaker), ['c1', 'c2', 'c3', 'c1', 'c2', 'c3', 'c1', 'c2', 'c3']);
  assert.ok(sug.every((m) => m.suggested === true));
  // 2:35 = 155 秒 → 最接近的 cue 開始於 150 或 160（差 5 秒）；每個標記離說明的時間不超過 5 秒
  const times = [155, 767, 1377, 1990, 2600, 3212, 3822, 4434, 5046];
  sug.forEach((m, k) => assert.ok(Math.abs(cues[m.cue].start - times[k]) <= 5, `mark ${k}`));
  assert.ok(!sug.some((m) => m.speaker === 'mod'), 'the 0:13 host line is redundant and the lines between candidates are not guessed');
});

test('suggestMarks ignores lines with no cue within 20 s, lines that name nobody, and descriptions without a schedule', () => {
  const short = cueList(100); // 到 990 秒
  const sug = suggestMarks({ description: DESC, cues: short, candidates: cands3, moderator: '李進勇' });
  assert.deepEqual(sug.map((m) => m.speaker), ['c1', 'c2']); // 22:57 = 1377 秒離最後一個 cue 太遠
  assert.deepEqual(suggestMarks({ description: '大家好\n沒有時間表', cues: short, candidates: cands3 }), []);
  assert.deepEqual(suggestMarks({ description: '0:44 程序說明\n第一輪\n0:50 王韻茹委員', cues: short, candidates: cands3, moderator: '李進勇' }), []);
  assert.deepEqual(suggestMarks({ description: DESC, cues: [], candidates: cands3 }), []);
  assert.deepEqual(suggestMarks({ description: DESC, cues: short, candidates: [] }), []);
});

test('suggestMarks: a moderator line gives a host mark only when it changes the speaker; the description time per turn is not used', () => {
  const cues = cueList(300);
  const desc = '每人每輪10分鐘\n0:30 侯友宜先生\n5:00 李進勇主任委員\n6:00 賴清德先生';
  const sug = suggestMarks({ description: desc, cues, candidates: cands3, moderator: '李進勇' });
  assert.deepEqual(sug.map((m) => [m.cue, m.speaker]), [[3, 'c1'], [30, 'mod'], [36, 'c2']]);
});
