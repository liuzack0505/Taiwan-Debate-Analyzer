import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basicAnswer } from './helpers/model-answers.ts';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';

const tmp = mkdtempSync(path.join(tmpdir(), 'debate-transcript-'));
const dataDir = path.join(tmp, 'data');

// seconds 秒的 16 kHz 靜音 wav（只需要長度夠）
function wavFile(seconds: number, name = 'audio.wav') {
  const pcm = Buffer.alloc(seconds * 32000);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  const file = path.join(tmp, name);
  writeFileSync(file, Buffer.concat([h, pcm]));
  return file;
}

// 假的 OpenRouter：/chat 找候選人（在文字裡有的名字才回）、/audio 辨識（簡體、帶標點、每字 0.1 秒）
const TEXT = '各位观众大家好，今天谈预算。';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let audioRequests: any[] = [];
let chatRequests: string[] = [];
let audioStarted = 0; // 語音辨識請求「開始」的次數（請求一到就算，不等整段音訊上傳完）
let audioMode = 'ok'; // ok | fail | slow
let chatMode = 'good'; // good | garbage | slow
const fake = createServer((req, res) => {
  if (req.url === '/audio') audioStarted++;
  let raw = '';
  req.on('data', (d) => (raw += d));
  req.on('end', async () => {
    const body = JSON.parse(raw || '{}');
    res.setHeader('content-type', 'application/json');
    if (req.url === '/audio') {
      audioRequests.push(body);
      if (audioMode === 'slow') await new Promise((r) => setTimeout(r, 1500));
      if (audioMode === 'fail') return res.writeHead(500).end(JSON.stringify({ error: { message: 'boom' } }));
      const words = [...TEXT.replace(/[，。]/g, '')].map((word, i) => ({ word, start: i * 0.1, end: i * 0.1 + 0.09 }));
      const segments = [
        { start: 0, end: 0.6, text: '各位观众大家好，', speaker: 0 },
        { start: 0.7, end: 1.2, text: '今天谈预算。', speaker: 1 },
      ];
      return res.end(JSON.stringify({ text: TEXT, words, segments, usage: { seconds: 8, cost: 0.002 } }));
    }
    const basic = basicAnswer(body.messages ?? []); // 講者模型、分析的步驟：最小的答案，不算在找候選人的請求裡
    if (basic) return res.end(JSON.stringify({ choices: [{ message: { content: basic } }] }));
    chatRequests.push(body.messages.at(-1).content);
    if (chatMode === 'slow') await new Promise((r) => setTimeout(r, 1500));
    const content =
      chatMode === 'garbage'
        ? 'sorry, no json'
        : JSON.stringify({
            candidates: [
              { name: '林志明', number: 1 },
              { name: '陳美玲', number: 2 },
              { name: '張建國', number: 3 },
            ],
            moderator: '王大明',
          });
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});

const apps: RunningApp[] = [];
const start = async (env: Record<string, string>) => {
  const a = await startApp({
    DATA_DIR: dataDir,
    TYPESAFE_API_KEY: '' /* 逐句分類用關鍵字（不送 Jev）；語言模型送到假的 OpenRouter */,
    CLOUD_ASR_RETRY_MS: '1',
    ...env,
  });
  apps.push(a);
  return a.url;
};
let named: string; // 標題和說明裡有候選人名字的伺服器
let blank: string; // 標題和說明沒有名字的伺服器
let long: string; // 影片比較長（7 段），測取消用
let mock: string; // 模擬模式（MOCK=1）：不送任何要付費的請求
before(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  const base = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  const common = {
    OPENROUTER_API_KEY: 'test',
    OPENROUTER_ENDPOINT: `${base}/chat`,
    OPENROUTER_MODEL: 'fake/model',
    OPENROUTER_AUDIO_ENDPOINT: `${base}/audio`,
    DEBATE_TEST_AUDIO: wavFile(8),
  };
  const namedMeta = JSON.stringify({
    title: '新港市長候選人政見發表會',
    description: '候選人：1號林志明、2號陳美玲、3號張建國；主持人：王大明',
  });
  named = await start({ ...common, DEBATE_TEST_META: namedMeta });
  blank = await start({
    ...common,
    DEBATE_TEST_META: JSON.stringify({ title: '一場沒有寫名字的影片', description: '歡迎收看' }),
  });
  long = await start({ ...common, DEBATE_TEST_META: namedMeta, DEBATE_TEST_AUDIO: wavFile(850, 'long.wav') });
  mock = await start({ ...common, DEBATE_TEST_META: namedMeta, MOCK: '1' });
});
after(async () => {
  for (const a of apps) await a.stop();
  fake.close();
});

const URL_OK = 'https://www.youtube.com/watch?v=abcdefghijk';
const post = (base: string, url: string, body: unknown) =>
  fetch(`${base}${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const runsFolder = path.join(dataDir, 'runs');
const runDirs = () => (existsSync(runsFolder) ? readdirSync(runsFolder) : []);
const readRun = (id: string) => JSON.parse(readFileSync(path.join(dataDir, 'runs', id, 'run.json'), 'utf8'));
const readTranscript = (id: string) =>
  JSON.parse(readFileSync(path.join(dataDir, 'runs', id, 'transcript.json'), 'utf8'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reset = () => {
  audioRequests = [];
  audioStarted = 0;
  chatRequests = [];
  audioMode = 'ok';
  chatMode = 'good';
};
const CANDS = [
  { name: '林志明', number: 1 },
  { name: '陳美玲', number: 2 },
  { name: '張建國', number: 3 },
];
const REF_FULL = '[00:00] 各位觀眾，大家好。\n[00:05] 今天談預算。';

// 開始轉錄（202 { runId }），等轉錄這一步結束；回傳 runId、每次輪詢看到的進度、和結束時的步驟狀態
async function transcribe(base: string, body: unknown) {
  const res = await post(base, '/api/transcript', body);
  assert.equal(res.status, 202);
  const { runId } = await res.json();
  const seen: { stage?: string; done?: number; total?: number }[] = [];
  for (let i = 0; i < 400; i++) {
    const p = await (await fetch(`${base}/api/runs/${runId}/progress`)).json();
    if (!p.running) break;
    if (p.progress) seen.push(p.progress);
    await sleep(20);
  }
  const stage = readRun(runId).stages.transcript;
  return { runId, seen, stage };
}

// ---- POST /api/candidates ----

test('candidates: the title and description are read and the names come back, with no run and no audio', async () => {
  reset();
  const before = runDirs().length;
  const res = await post(named, '/api/candidates', { url: URL_OK });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.videoId, 'abcdefghijk');
  assert.equal(j.title, '新港市長候選人政見發表會');
  assert.deepEqual(
    j.candidates.map((c: { id: string; name: string; number: number }) => [c.id, c.name, c.number]),
    [
      ['c1', '林志明', 1],
      ['c2', '陳美玲', 2],
      ['c3', '張建國', 3],
    ],
  );
  assert.equal(j.moderator, '王大明');
  assert.equal(j.warning, null);
  assert.equal(audioRequests.length, 0);
  assert.equal(chatRequests.length, 1);
  assert.equal(runDirs().length, before, 'no run folder is created');
});

test('candidates: nobody named gives an empty list with the reason; a model failure too; an invalid URL is 400', async () => {
  reset();
  chatMode = 'garbage';
  const failed = await (await post(named, '/api/candidates', { url: URL_OK })).json();
  assert.deepEqual(failed.candidates, []);
  assert.match(failed.warning, /無法使用/);
  chatMode = 'good';
  // 說明裡沒有名字：模型回的名字不在文字裡，全部被丟掉 → 找不到
  const none = await (await post(blank, '/api/candidates', { url: URL_OK })).json();
  assert.deepEqual(none.candidates, []);
  assert.match(none.warning, /找不到候選人/);
  const bad = await post(named, '/api/candidates', { url: 'https://example.com/nothing' });
  assert.equal(bad.status, 400);
  assert.equal((await post(named, '/api/candidates', {})).status, 400);
});

// ---- POST /api/transcript ----

test('transcript: URL only → audio is transcribed, the confirmed names go along as keywords, the run keeps candidates and moderator', async () => {
  reset();
  audioMode = 'slow'; // 慢一點，輪詢才看得到辨識的進度
  const { runId, seen, stage } = await transcribe(named, { url: URL_OK, candidates: CANDS, moderator: '王大明' });
  assert.equal(stage.status, 'done');
  const chunks = seen.filter((p) => p.stage === 'chunks');
  assert.ok(chunks.length, `progress seen: ${JSON.stringify(seen)}`);
  assert.equal(chunks[0].total, 1);
  assert.ok(!seen.some((p) => p.stage === 'align'));
  assert.equal(audioRequests.length, 1);
  assert.deepEqual(audioRequests[0].provider.options.azure.phraseList.phrases, [
    '林志明',
    '陳美玲',
    '張建國',
    '王大明',
  ]);
  assert.equal(audioRequests[0].language, 'zh');
  const t = readTranscript(runId);
  assert.equal(t.via, 'cloud');
  // 說話者辨識：每一段音訊的說話者和文字（繁體）、影片裡的時間都存在逐字稿裡；請求有要求說話者辨識
  assert.deepEqual(t.voices, [
    { piece: 0, voice: 0, start: 0, end: 0.6, text: '各位觀眾大家好，' },
    { piece: 0, voice: 1, start: 0.7, end: 1.2, text: '今天談預算。' },
  ]);
  assert.deepEqual(audioRequests[0].provider.options.azure.diarization, { enabled: true });
  assert.deepEqual(
    t.cues.map((c: { text: string }) => c.text),
    ['各位觀眾大家好，', '今天談預算。'],
  );
  assert.ok(t.cues[0].start >= 0 && t.cues[1].end <= 8);
  const run = readRun(runId);
  assert.equal(run.source.kind, 'youtube');
  assert.equal(run.source.confirmed, true);
  assert.equal(run.source.videoId, 'abcdefghijk');
  assert.equal(run.source.reference, undefined);
  assert.deepEqual(
    run.candidates.map((c: { id: string; name: string; number: number }) => [c.id, c.name, c.number]),
    [
      ['c1', '林志明', 1],
      ['c2', '陳美玲', 2],
      ['c3', '張建國', 3],
    ],
  );
  assert.equal(run.moderator, '王大明');
  assert.equal(run.stages.transcript.status, 'done');
});

test('transcript: the start answers at once with the run id, before any audio is downloaded or sent', async () => {
  reset();
  audioMode = 'slow';
  const t0 = Date.now();
  const res = await post(named, '/api/transcript', { url: URL_OK, candidates: [] });
  assert.equal(res.status, 202);
  const { runId, run } = await res.json();
  assert.ok(Date.now() - t0 < 1500, 'answered before the slow transcription request finished');
  assert.equal(run.id, runId);
  assert.equal(run.stages.transcript.status, 'running');
  assert.equal(run.source.videoId, 'abcdefghijk'); // 轉錄還在進行時，頁面就有縮圖和標題可以顯示
  assert.ok(run.source.title);
  // 已經在跑：同一筆再開始一次是 409，跑著的那份不受影響
  const again = await post(named, '/api/transcript', { runId });
  assert.equal(again.status, 409);
  // 沒有任何連線開著（就像網頁關掉了）：轉錄照樣做完
  for (let i = 0; i < 200 && readRun(runId).stages.transcript.status === 'running'; i++) await sleep(25);
  assert.equal(readRun(runId).stages.transcript.status, 'done');
  assert.equal(readTranscript(runId).cues.length, 2);
  assert.equal(audioRequests.length, 1);
});

test('transcript: an empty confirmed list sends no keyword list', async () => {
  reset();
  const { runId } = await transcribe(named, { url: URL_OK, candidates: [] });
  assert.equal(audioRequests.length, 1);
  assert.equal(audioRequests[0].provider.options.azure.phraseList, undefined); // 只有說話者辨識，沒有關鍵字清單
  assert.equal(readRun(runId).candidates.length, 0);
});

test('transcript: a reference with timestamps and punctuation needs no audio and no transcription request', async () => {
  reset();
  const { runId } = await transcribe(named, { url: URL_OK, reference: REF_FULL, candidates: CANDS });
  assert.equal(audioRequests.length, 0);
  assert.equal(readTranscript(runId).via, 'reference');
  assert.equal(readTranscript(runId).voices, undefined); // 沒有轉錄音訊：沒有說話者
  assert.deepEqual(
    readTranscript(runId).cues.map((c: { text: string }) => c.text),
    ['各位觀眾，', '大家好。', '今天談預算。'],
  );
  assert.equal(readFileSync(path.join(dataDir, 'runs', runId, 'reference.txt'), 'utf8'), REF_FULL);
  assert.deepEqual(readRun(runId).source.reference, { timestamps: true, punctuation: true });
});

test('transcript: a reference without timestamps is aligned to the transcribed audio and keeps its own text', async () => {
  reset();
  const { runId } = await transcribe(named, {
    url: URL_OK,
    reference: '各位觀眾，大家好。今天談預算。',
    candidates: CANDS,
  });
  // 對齊階段的進度回報在 source.test.ts（buildTranscript 的 onProgress）測：對齊只要幾毫秒，輪詢看不到
  assert.equal(audioRequests.length, 1);
  assert.equal(readTranscript(runId).via, 'cloud+reference');
  assert.deepEqual(
    readTranscript(runId).cues.map((c: { text: string }) => c.text),
    ['各位觀眾，', '大家好。', '今天談預算。'],
  );
  assert.equal(readTranscript(runId).voices.length, 2); // 對照逐字稿：還是轉錄了音訊，說話者也留著
  assert.deepEqual(readRun(runId).source.reference, { timestamps: false, punctuation: true });
});

test('transcript: a reference with timestamps but no punctuation takes its marks from the transcribed audio', async () => {
  reset();
  const { runId } = await transcribe(named, {
    url: URL_OK,
    reference: '[00:00] 各位觀眾大家好\n[00:05] 今天談預算',
    candidates: CANDS,
  });
  assert.equal(audioRequests.length, 1);
  assert.equal(readTranscript(runId).via, 'cloud+reference');
  const texts = readTranscript(runId).cues.map((c: { text: string }) => c.text);
  assert.equal(texts.join(''), '各位觀眾大家好，今天談預算。');
  assert.ok(texts.some((x: string) => x.endsWith('。')));
});

test('transcript: an invalid URL is a 400 and nothing is created', async () => {
  reset();
  const before = runDirs().length;
  const res = await post(named, '/api/transcript', { url: 'https://example.com/x', candidates: [] });
  assert.equal(res.status, 400);
  assert.equal((await post(named, '/api/transcript', {})).status, 400);
  assert.equal(runDirs().length, before);
  assert.equal(audioRequests.length, 0);
});

test('transcript: a chunk that keeps failing fails the step with the time range and the service error', async () => {
  reset();
  audioMode = 'fail';
  const { runId, stage } = await transcribe(named, { url: URL_OK, candidates: [] });
  assert.equal(stage.status, 'failed');
  assert.match(stage.error, /第 0–8 秒轉錄失敗.*500.*boom/);
  assert.equal(audioRequests.length, 5, 'one try plus four retries');
  // 從這一步繼續：用紀錄裡存的網址和候選人重試，這次成功
  reset();
  const again = await transcribe(named, { runId });
  assert.equal(again.stage.status, 'done');
  assert.equal(readTranscript(runId).via, 'cloud');
});

test('transcript: cancel stops further chunk requests, marks the step failed "已取消", and it can be started again', {
  timeout: 60000,
}, async () => {
  reset();
  audioMode = 'slow';
  const res = await post(long, '/api/transcript', { url: URL_OK, candidates: [] });
  assert.equal(res.status, 202);
  const { runId } = await res.json();
  // 等到開始送辨識請求，進度裡看得到總共幾段
  let progress: { stage?: string; done?: number; total?: number } | null = null;
  for (let i = 0; i < 200 && !(audioRequests.length && progress?.stage === 'chunks'); i++) {
    progress = (await (await fetch(`${long}/api/runs/${runId}/progress`)).json()).progress;
    await sleep(25);
  }
  assert.equal(progress?.stage, 'chunks');
  assert.equal(progress?.total, 7);
  assert.equal((await post(long, `/api/runs/${runId}/transcript/cancel`, {})).status, 202);
  for (let i = 0; i < 200 && readRun(runId).stages.transcript.status === 'running'; i++) await sleep(25);
  // 同時最多送 3 段：取消時已經在路上的請求可能稍晚才到假的服務，所以在步驟結束之後才數。
  // 只會有取消前已經開始的那幾段（最多 3 段），之後一段也不再送
  const sentAtCancel = audioStarted;
  assert.ok(sentAtCancel <= 3, `${sentAtCancel} chunks were sent`);
  await sleep(2000); // 已經送出去的請求回來之後，也不會再送下一段
  assert.equal(audioStarted, sentAtCancel, 'no chunk is sent after the cancel');
  const st = readRun(runId).stages.transcript;
  assert.equal(st.status, 'failed');
  assert.match(st.error, /已取消/);
  assert.deepEqual(await (await fetch(`${long}/api/runs/${runId}/progress`)).json(), { running: false });
  assert.equal((await post(long, `/api/runs/${runId}/transcript/cancel`, {})).status, 404); // 沒有在跑的工作
  // 取消之後可以重新開始
  reset();
  const again = await post(long, '/api/transcript', { runId });
  assert.equal(again.status, 202);
  for (let i = 0; i < 400 && readRun(runId).stages.transcript.status === 'running'; i++) await sleep(25);
  assert.equal(readRun(runId).stages.transcript.status, 'done');
  assert.equal(audioRequests.length, 7);
});

// ---- POST /api/speakers 沿用確認過的候選人 ----

const speakerCues = [
  { text: '各位觀眾大家好，', start: 0 },
  { text: '今天談預算。', start: 2 },
];

test('speakers: the confirmed candidates are reused with no model call, edits included', async () => {
  reset();
  const edited = [
    { name: '林志明', number: 1 },
    { name: '手動加的人', number: null },
  ];
  const { runId } = await transcribe(named, { url: URL_OK, candidates: edited, moderator: '王大明' });
  chatRequests.length = 0;
  const r = await (await post(named, '/api/speakers', { runId, videoId: 'abcdefghijk', cues: speakerCues })).json();
  assert.equal(chatRequests.length, 0, 'no model call to find candidates');
  assert.deepEqual(
    r.candidates.map((c: { id: string; name: string; number: number | null }) => [c.id, c.name, c.number]),
    [
      ['c1', '林志明', 1],
      ['c2', '手動加的人', null],
    ],
  );
  assert.equal(r.moderator, '王大明');
  assert.equal(r.warning, null);
});

test('speakers: a confirmed but empty list reads only the transcript opening, not the title and description again', async () => {
  reset();
  const { runId } = await transcribe(blank, { url: URL_OK, candidates: [] });
  const r = await (
    await post(blank, '/api/speakers', {
      runId,
      videoId: 'abcdefghijk',
      cues: [
        { text: '各位好我是林志明還有陳美玲和張建國', start: 0 },
        { text: '主持人王大明', start: 3 },
      ],
    })
  ).json();
  assert.equal(chatRequests.length, 1);
  assert.match(chatRequests[0], /逐字稿開頭/);
  assert.doesNotMatch(chatRequests[0], /歡迎收看/, 'the description is not sent again');
  assert.deepEqual(
    r.candidates.map((c: { name: string }) => c.name),
    ['林志明', '陳美玲', '張建國'],
  );
});

test('speakers: a client that gives up does not stop the search; the result is still saved to the run', async () => {
  reset();
  const { runId } = await transcribe(blank, { url: URL_OK, candidates: [] });
  chatMode = 'slow';
  const ac = new AbortController();
  const pending = fetch(`${blank}/api/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ runId, cues: [{ text: '各位好我是林志明還有陳美玲和張建國', start: 0 }] }),
    signal: ac.signal,
  }).catch(() => null);
  for (let i = 0; i < 100 && !chatRequests.length; i++) await sleep(20);
  ac.abort(); // 網頁關掉了
  await pending;
  for (let i = 0; i < 200 && readRun(runId).stages.speakers.status !== 'done'; i++) await sleep(25);
  assert.equal(readRun(runId).stages.speakers.status, 'done');
  const saved = JSON.parse(readFileSync(path.join(dataDir, 'runs', runId, 'speakers.json'), 'utf8'));
  assert.deepEqual(
    saved.candidates.map((c: { name: string }) => c.name),
    ['林志明', '陳美玲', '張建國'],
  );
});

test('transcript in mock mode: audio is refused with the reason; a reference with times and punctuation still works', async () => {
  reset();
  const refused = await transcribe(mock, { url: URL_OK, candidates: CANDS });
  assert.equal(refused.stage.status, 'failed');
  assert.match(refused.stage.error, /模擬模式/);
  assert.equal(audioStarted, 0, 'no audio is sent');
  const ok = await transcribe(mock, { url: URL_OK, reference: REF_FULL, candidates: CANDS });
  assert.equal(ok.stage.status, 'done');
  assert.equal(readTranscript(ok.runId).via, 'reference');
  // 找候選人也不送請求：說明為什麼
  const res = await post(mock, '/api/candidates', { url: URL_OK });
  const body = await res.json();
  assert.deepEqual(body.candidates, []);
  assert.match(body.warning, /模擬模式/);
  assert.equal(chatRequests.length, 0);
  // 設定：模擬模式下沒有語言模型（金鑰有設也一樣），逐句分類是模擬的
  const config = await (await fetch(`${mock}/api/config`)).json();
  assert.deepEqual(
    [config.mode, config.speakers.available, config.units.model, config.exchanges.model],
    ['mock', false, null, null],
  );
  const live = await (await fetch(`${named}/api/config`)).json();
  assert.deepEqual([live.mode, live.speakers.available], ['mock', true]); // 沒有 Jev 金鑰：分類模擬，語言模型照樣有
});
