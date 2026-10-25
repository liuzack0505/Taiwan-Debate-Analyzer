import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCorrections } from '../public/segment.js';
import {
  buildSegments, chat, filterCorrections, identify, identifyCandidates, openingCues, parseSchedule, stripHonorific, validateCandidates, segmentsToSpeakers, trimmedSeconds, validateSegments,
} from '../lib/speakers.js';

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
const seg = (speaker, from, to, extra = {}) => ({ speaker, from, to, trimmed: false, reason: null, ...extra });

test('validateSegments accepts a contiguous cover, merges equal neighbours and clips text', () => {
  const r = validateSegments(
    { segments: [seg('host', 0, 4), seg('host', 5, 9, { note: '  rules  ' }), seg('candidate_1', 10, 18), seg('other', 19, 19, { trimmed: true, reason: ' 廣告 ', note: 'x'.repeat(200) })] },
    2,
    N
  );
  assert.equal(r.length, 3);
  assert.deepEqual(r[0], { speaker: 'host', from: 0, to: 9, trimmed: false, reason: null, note: null });
  assert.equal(r[2].reason, '廣告');
  assert.equal(r[2].note.length, 80);
  // trimmed 沒寫就當 false；不同 trimmed 的相鄰段不合併
  const r2 = validateSegments({ segments: [{ speaker: 'host', from: 0, to: 9 }, seg('host', 10, 19, { trimmed: true, reason: '音樂' })] }, 1, N);
  assert.deepEqual(r2.map((g) => g.trimmed), [false, true]);
});

test('validateSegments rejects gaps, overlaps, bad ranges, unknown speakers and unexplained trims', () => {
  const bad = (segments, re, nc = 2) => assert.throws(() => validateSegments({ segments }, nc, N), re);
  bad([seg('host', 0, 9), seg('candidate_1', 12, 19)], /沒有被任何一段涵蓋/); // 缺 10–11
  bad([seg('host', 0, 9), seg('candidate_1', 8, 19)], /重複涵蓋/);
  bad([seg('host', 1, 19)], /沒有被任何一段涵蓋/); // 第一段沒有從 0 開始
  bad([seg('host', 0, 15)], /最後一段要涵蓋到編號 19/);
  bad([seg('host', 0, 20)], /不合法/);
  bad([seg('host', 5, 3)], /不合法/);
  bad([seg('host', 0.5, 19)], /整數/);
  bad([seg('mod', 0, 19)], /未知的講者/);
  bad([seg('candidate_3', 0, 19)], /未知的講者/); // 只有 2 位候選人
  bad([seg('candidate_1', 0, 19)], /未知的講者/, 0);
  bad([seg('other', 0, 19, { trimmed: true })], /沒有 reason/);
  bad([seg('other', 0, 19, { trimmed: true, reason: '  ' })], /沒有 reason/);
  bad([seg('host', 0, 19, { trimmed: 'true' })], /true 或 false/);
  bad([], /非空/);
  assert.throws(() => validateSegments({}, 1, N), /非空/);
  assert.throws(() => validateSegments({ segments: ['x'] }, 1, N), /物件/);
});

test('buildSegments numbers the segments from 1 and takes times from the cues, not from the model', () => {
  const cues = Array.from({ length: 6 }, (_, i) => ({ start: i * 10 + 3, text: `c${i}` }));
  const segs = buildSegments(validateSegments({ segments: [seg('host', 0, 1), seg('candidate_2', 2, 5)] }, 2, 6), cues);
  assert.deepEqual(segs.map((g) => g.state), [1, 2]);
  assert.deepEqual(segs[0].time, { start: 3, end: 23 }); // 到下一段 cue 的開始
  assert.deepEqual(segs[1].time, { start: 23, end: 53 }); // 最後一個 cue 沒有 end 就用自己的 start
  const withEnd = buildSegments([seg('host', 0, 0)], [{ start: 1, end: 4, text: 'x' }]);
  assert.deepEqual(withEnd[0].time, { start: 1, end: 4 });
});

test('segmentsToSpeakers maps host/other/candidate_K to the page ids and trimmedSeconds adds flagged time', () => {
  const cands2 = [{ id: 'c7' }, { id: 'c9' }];
  const cues = Array.from({ length: 6 }, (_, i) => ({ start: i * 10, text: `c${i}` }));
  const segs = buildSegments(validateSegments({ segments: [seg('host', 0, 0), seg('candidate_2', 1, 3), seg('other', 4, 5, { trimmed: true, reason: '廣告' })] }, 2, 6), cues);
  assert.deepEqual(segmentsToSpeakers(segs, cands2, 6), ['mod', 'c9', 'c9', 'c9', 'other', 'other']);
  assert.equal(trimmedSeconds(segs), 10); // 第 4 段開始 40 秒，最後一個 cue 沒有 end → 自己的 start，所以 40 → 50
});

test('filterCorrections keeps only supported, bounded, present corrections', () => {
  const text = '主持人請侯友宜發言，同友宜謝謝大家，同友宜再說一次';
  const sources = ['侯友宜', '賴清德']; // 真正的來源：只有候選人的名字
  const r = filterCorrections(
    [
      { from: '同友宜', to: '侯友宜' }, // 好
      { from: '同友宜', to: '侯友宜' }, // 重複
      { from: '侯友宜', to: '侯友宜' }, // 相同
      { from: '不存在', to: '賴清德' }, // from 不在逐字稿
      { from: '主持人', to: '賴清德' }, // 長度差沒問題，但不像、也沒有共用字
      { from: '請', to: '王' }, // from 太短
      { from: '同友宜', to: '馬英九' }, // to 不是候選人名字
      { from: '同友宜', to: '侯友宜先生先生' }, // 長度差太大
    ],
    { text, sources }
  );
  assert.deepEqual(r.map((x) => x.from), ['同友宜']);
  assert.equal(r[0].count, 2);
  assert.deepEqual(filterCorrections([{ from: '同友宜', to: '馬英九' }], { text, sources }), []);
  assert.deepEqual(filterCorrections('oops', { text, sources }), []);
  assert.equal(filterCorrections(Array.from({ length: 5 }, (_, i) => ({ from: `同友宜${i}`, to: '侯友宜' })), { text: '同友宜0同友宜1同友宜2', sources, max: 2 }).length, 2);
});

test('filterCorrections rejects a fix that does not look like its target or looks more like another candidate', () => {
  const sources = ['侯友宜', '賴清德', '柯文哲'];
  const text = '張三豐說話 奈清德發言 何友宜來了 賴子齊上台 耐先生再說 講活友宜';
  const kept = filterCorrections(
    [
      { from: '張三豐', to: '侯友宜' }, // 三個字都不一樣：不接受
      { from: '奈清德', to: '賴清德' }, // 共用「清德」
      { from: '何友宜', to: '賴清德' }, // 比較像侯友宜（共用「友宜」），不能改成賴清德
      { from: '何友宜', to: '侯友宜' }, // 這個才對
      { from: '賴子齊', to: '賴清德' }, // 共用「賴」
      { from: '耐先生', to: '賴清德' }, // 只有「姓＋頭銜」：保留這種稱呼，改成「賴先生」（不展開成全名）
      { from: '講活友宜', to: '侯友宜' },
    ],
    { text, sources }
  );
  assert.deepEqual(kept.map((c) => `${c.from}→${c.to}`), ['奈清德→賴清德', '何友宜→侯友宜', '賴子齊→賴清德', '耐先生→賴先生', '講活友宜→侯友宜']);
});

test('filterCorrections keeps the title that is in the text and only replaces the name part', () => {
  const sources = ['侯友宜', '賴清德', '柯文哲'];
  const text = '奈清德先生發言 同友宜市長說話 耐清德主席 市長同友宜上台 耐先生再說';
  const kept = filterCorrections(
    [
      { from: '奈清德先生', to: '賴清德先生' }, // 有頭銜：照樣保留
      { from: '奈清德先生', to: '賴清德' }, // 重複的 from 不再處理
      { from: '同友宜市長', to: '侯友宜' }, // to 沒寫頭銜，補上 from 的「市長」
      { from: '耐清德主席', to: '賴清德市長' }, // 頭銜不一樣：不接受
      { from: '市長同友宜', to: '侯友宜' }, // 前面的頭銜也保留
      { from: '耐先生', to: '賴清德' }, // 只有「姓＋頭銜」：改成「賴先生」，不展開成全名
    ],
    { text, sources }
  );
  assert.deepEqual(kept.map((c) => [c.from, c.to]), [['奈清德先生', '賴清德先生'], ['同友宜市長', '侯友宜市長'], ['市長同友宜', '市長侯友宜'], ['耐先生', '賴先生']]);
  assert.ok(kept.every((c) => c.count === 1));
  // 套到逐字稿上：頭銜還在
  const out = applyCorrections([{ start: 0, end: 1, text: '奈清德先生發言 同友宜市長說話' }], kept);
  assert.equal(out[0].text, '賴清德先生發言 侯友宜市長說話');
});

test('filterCorrections keeps a surname-plus-title address as it is, and refuses it when the surname is ambiguous or the target is not a candidate', () => {
  const sources = ['侯友宜', '賴清德', '柯文哲'];
  const text = '耐先生說 科市長說 耐先生再說';
  const ok = (corr, src = sources) => filterCorrections(corr, { text, sources: src }).map((c) => `${c.from}→${c.to}`);
  assert.deepEqual(ok([{ from: '耐先生', to: '賴清德' }]), ['耐先生→賴先生']);
  assert.deepEqual(ok([{ from: '耐先生', to: '賴先生' }]), ['耐先生→賴先生']); // to 也可以只寫姓加頭銜
  assert.deepEqual(ok([{ from: '科市長', to: '柯文哲' }]), ['科市長→柯市長']);
  assert.deepEqual(ok([{ from: '耐先生', to: '賴清德市長' }]), []); // 頭銜不一樣
  assert.deepEqual(ok([{ from: '耐先生', to: '馬英九' }]), []); // 不是候選人
  assert.deepEqual(ok([{ from: '耐先生', to: '賴先生' }], ['賴清德', '賴志明']), []); // 兩位候選人同姓，不知道是哪一位
  assert.equal(filterCorrections([{ from: '耐先生', to: '賴清德' }], { text, sources })[0].count, 2);
});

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
  const calls = [];
  const chatFn = async (messages) => {
    calls.push(messages);
    return JSON.stringify({ candidates: [{ name: '侯友宜先生' }, { name: '賴清德' }, { name: '柯文哲' }, { name: '蔡英文' }], moderator: '李進勇' });
  };
  const stages = [];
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
  let calls = [];
  const viaMeta = async (messages) => {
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
  await assert.rejects(identifyCandidates({ meta: META, cues: cuesWithIntro, chatFn: none }), (e) => e.status === 502 && /找不到候選人/.test(e.message));
  await assert.rejects(identifyCandidates({ meta: null, cues: [], chatFn: none }), /找不到候選人/);

  let n = 0;
  const flaky = async () => (++n < 3 ? '不是 JSON' : JSON.stringify({ candidates: [{ name: '侯友宜' }] }));
  const r = await identifyCandidates({ meta: META, cues: [], chatFn: flaky });
  assert.equal(n, 3);
  assert.equal(r.candidates.length, 1);
  n = 0;
  await assert.rejects(identifyCandidates({ meta: META, cues: [], chatFn: async () => (n++, '壞掉') }), (e) => e.status === 502 && /無法使用/.test(e.message));
  assert.equal(n, 3);
});

// ---- identify（模型用假的） ----

const cands = [{ id: 'c1', number: 1, name: '侯友宜' }, { id: 'c2', number: 2, name: '賴清德' }];
const mkCues = (n) => Array.from({ length: n }, (_, i) => ({ start: i * 2, end: i * 2 + 2, text: i === 3 ? '同友宜說話' : `第${i}段` }));

test('identify sends the whole transcript in one call and returns segments, speakers and filtered corrections', async () => {
  const cues = mkCues(40);
  const calls = [];
  const chatFn = async (messages) => {
    calls.push(messages);
    return JSON.stringify({
      segments: [
        seg('host', 0, 9),
        seg('candidate_1', 10, 29, { note: '第一輪' }),
        seg('host', 30, 37),
        seg('other', 38, 39, { trimmed: true, reason: '廣告' }),
      ],
      corrections: [{ from: '同友宜', to: '侯友宜' }, { from: '第5段', to: '馬英九' }],
    });
  };
  const progress = [];
  const r = await identify({ cues, candidates: cands, meta: { title: 't', description: '李進勇' }, chatFn, onProgress: (p) => progress.push(p.stage) });
  assert.equal(calls.length, 1);
  assert.match(calls[0].at(-1).content, /段落編號 0 到 39/);
  assert.match(calls[0].at(-1).content, /\n39\|/); // 最後一段也在
  assert.match(calls[0][0].content, /candidate_1：侯友宜/); // 提示詞用 candidate_K 稱呼候選人
  assert.deepEqual(r.segments.map((g) => [g.state, g.speaker, g.trimmed]), [[1, 'host', false], [2, 'candidate_1', false], [3, 'host', false], [4, 'other', true]]);
  assert.equal(r.segments[1].note, '第一輪');
  assert.deepEqual(r.segments[1].time, { start: 20, end: 60 });
  assert.equal(r.speakers.length, 40);
  assert.equal(r.speakers[0], 'mod');
  assert.equal(r.speakers[10], 'c1');
  assert.equal(r.speakers[39], 'other');
  assert.equal(r.trimmedSeconds, 4); // 第 38 段開始 76 秒，最後一個 cue 沒有 end → 自己的 start 78
  // 校正的 to 必須是候選人名字：同友宜→侯友宜 被接受，→馬英九 被丟掉
  assert.deepEqual(r.corrections, [{ from: '同友宜', to: '侯友宜', count: 1 }]);
  assert.deepEqual(progress, ['speakers']);
});

test('identify retries invalid output then succeeds; fails atomically when it never does', async () => {
  const cues = mkCues(5);
  let n = 0;
  const flaky = async () => (++n < 3 ? JSON.stringify({ segments: [seg('nobody', 0, 4)] }) : '```json\n{"segments":[{"speaker":"candidate_2","from":0,"to":4,"trimmed":false}]}\n```');
  const r = await identify({ cues, candidates: cands, meta: null, chatFn: flaky });
  assert.deepEqual(r.speakers, new Array(5).fill('c2'));
  assert.equal(n, 3);

  n = 0;
  const bad = async () => (n++, '不是 JSON');
  await assert.rejects(identify({ cues, candidates: cands, meta: null, chatFn: bad }), (e) => e.status === 502 && /無法使用/.test(e.message));
  assert.equal(n, 3);
});

test('identify does not retry transport errors (status errors propagate at once)', async () => {
  const { SpeakerError } = await import('../lib/speakers.js');
  let n = 0;
  const down = async () => { n++; throw new SpeakerError('缺少 OPENROUTER_API_KEY', 503); };
  await assert.rejects(identify({ cues: mkCues(3), candidates: cands, meta: null, chatFn: down }), (e) => e.status === 503);
  assert.equal(n, 1);
});

test('chat: a missing key is a clear 503 error; 429 and 5xx are retried with backoff', async () => {
  const keep = { k: process.env.OPENROUTER_API_KEY, m: process.env.OPENROUTER_MODEL };
  try {
    delete process.env.OPENROUTER_API_KEY;
    await assert.rejects(chat([]), (e) => e.status === 503 && /OPENROUTER_API_KEY/.test(e.message));
    process.env.OPENROUTER_API_KEY = 'test-key';
    process.env.OPENROUTER_MODEL = 'some/model';

    const replies = [{ ok: false, status: 429 }, { ok: false, status: 502 }, { ok: true, json: async () => ({ choices: [{ message: { content: '{"turns":[]}' } }] }) }];
    let calls = 0;
    const waits = [];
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
    await assert.rejects(chat([], { fetchImpl: always429, sleepImpl: async () => {} }), (e) => /429/.test(e.message));
    const unauthorized = async () => ({ ok: false, status: 401, text: async () => 'no' });
    await assert.rejects(chat([], { fetchImpl: unauthorized, sleepImpl: async () => {} }), /401/);
  } finally {
    for (const [k, v] of [['OPENROUTER_API_KEY', keep.k], ['OPENROUTER_MODEL', keep.m]]) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
});
