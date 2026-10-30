import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tmp = mkdtempSync(path.join(tmpdir(), 'debate-transcript-'));
const dataDir = path.join(tmp, 'data');

// 8 秒的 16 kHz wav（只需要長度夠）
function wavFile(seconds) {
  const pcm = Buffer.alloc(seconds * 32000);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  const file = path.join(tmp, 'audio.wav');
  writeFileSync(file, Buffer.concat([h, pcm]));
  return file;
}

// 假的 OpenRouter：/chat 找候選人（在文字裡有的名字才回）、/audio 辨識（簡體、帶標點、每字 0.1 秒）
const TEXT = '各位观众大家好，今天谈预算。';
let audioRequests = [];
let chatRequests = [];
let audioMode = 'ok'; // ok | fail | slow
let chatMode = 'good'; // good | garbage
const fake = createServer((req, res) => {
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
      return res.end(JSON.stringify({ text: TEXT, words, usage: { seconds: 8, cost: 0.002 } }));
    }
    chatRequests.push(body.messages.at(-1).content);
    const content = chatMode === 'garbage' ? 'sorry, no json' : JSON.stringify({ candidates: [{ name: '林志明', number: 1 }, { name: '陳美玲', number: 2 }, { name: '張建國', number: 3 }], moderator: '王大明' });
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});

const procs = [];
const start = (env, port) =>
  new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, MOCK: '1', CLOUD_ASR_RETRY_MS: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', (d) => /localhost/.test(String(d)) && resolve(p));
    p.on('error', reject);
    procs.push(p);
  });
let named; // 標題和說明裡有候選人名字的伺服器
let blank; // 標題和說明沒有名字的伺服器
before(async () => {
  await new Promise((r) => fake.listen(0, r));
  const base = `http://127.0.0.1:${fake.address().port}`;
  const common = { OPENROUTER_API_KEY: 'test', OPENROUTER_ENDPOINT: `${base}/chat`, OPENROUTER_MODEL: 'fake/model', OPENROUTER_AUDIO_ENDPOINT: `${base}/audio`, DEBATE_TEST_AUDIO: wavFile(8) };
  const port = 20000 + Math.floor(Math.random() * 20000);
  await start({ ...common, DEBATE_TEST_META: JSON.stringify({ title: '新港市長候選人政見發表會', description: '候選人：1號林志明、2號陳美玲、3號張建國；主持人：王大明' }) }, port);
  await start({ ...common, DEBATE_TEST_META: JSON.stringify({ title: '一場沒有寫名字的影片', description: '歡迎收看' }) }, port + 1);
  named = `http://localhost:${port}`;
  blank = `http://localhost:${port + 1}`;
});
after(() => {
  procs.forEach((p) => p.kill());
  fake.close();
});

const URL_OK = 'https://www.youtube.com/watch?v=abcdefghijk';
const post = (base, url, body, ndjson = false) =>
  fetch(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(ndjson ? { accept: 'application/x-ndjson' } : {}) }, body: JSON.stringify(body) });
const events = async (res) => (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
const runDirs = () => (existsSync(dataDir) ? readdirSync(dataDir) : []);
const readRun = (id) => JSON.parse(readFileSync(path.join(dataDir, id, 'run.json'), 'utf8'));
const readTranscript = (id) => JSON.parse(readFileSync(path.join(dataDir, id, 'transcript.json'), 'utf8'));
const reset = () => {
  audioRequests = [];
  chatRequests = [];
  audioMode = 'ok';
  chatMode = 'good';
};
const CANDS = [{ name: '林志明', number: 1 }, { name: '陳美玲', number: 2 }, { name: '張建國', number: 3 }];
const REF_FULL = '[00:00] 各位觀眾，大家好。\n[00:05] 今天談預算。';

// ---- POST /api/candidates ----

test('candidates: the title and description are read and the names come back, with no run and no audio', async () => {
  reset();
  const before = runDirs().length;
  const res = await post(named, '/api/candidates', { url: URL_OK });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.videoId, 'abcdefghijk');
  assert.equal(j.title, '新港市長候選人政見發表會');
  assert.deepEqual(j.candidates.map((c) => [c.id, c.name, c.number]), [['c1', '林志明', 1], ['c2', '陳美玲', 2], ['c3', '張建國', 3]]);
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
  const ev = await events(await post(named, '/api/transcript', { url: URL_OK, candidates: CANDS, moderator: '王大明' }, true));
  const result = ev.find((e) => e.type === 'result').data;
  const stages = [...new Set(ev.filter((e) => e.type === 'progress').map((e) => e.stage))];
  assert.ok(stages.includes('run') && stages.includes('chunks'), stages.join());
  assert.ok(!stages.includes('align'));
  assert.equal(result.via, 'cloud');
  assert.equal(audioRequests.length, 1);
  assert.deepEqual(audioRequests[0].provider.options.azure.phraseList.phrases, ['林志明', '陳美玲', '張建國', '王大明']);
  assert.equal(audioRequests[0].language, 'zh');
  const t = readTranscript(result.runId);
  assert.equal(t.via, 'cloud');
  assert.deepEqual(t.cues.map((c) => c.text), ['各位觀眾大家好，', '今天談預算。']);
  assert.ok(t.cues[0].start >= 0 && t.cues[1].end <= 8);
  const run = readRun(result.runId);
  assert.equal(run.source.kind, 'youtube');
  assert.equal(run.source.confirmed, true);
  assert.equal(run.source.videoId, 'abcdefghijk');
  assert.equal(run.source.reference, undefined);
  assert.deepEqual(run.candidates.map((c) => [c.id, c.name, c.number]), [['c1', '林志明', 1], ['c2', '陳美玲', 2], ['c3', '張建國', 3]]);
  assert.equal(run.moderator, '王大明');
  assert.equal(run.stages.transcript.status, 'done');
});

test('transcript: an empty confirmed list sends no keyword list', async () => {
  reset();
  const r = await (await post(named, '/api/transcript', { url: URL_OK, candidates: [] })).json();
  assert.equal(audioRequests.length, 1);
  assert.equal(audioRequests[0].provider, undefined);
  assert.equal(readRun(r.runId).candidates.length, 0);
});

test('transcript: a reference with timestamps and punctuation needs no audio and no transcription request', async () => {
  reset();
  const r = await (await post(named, '/api/transcript', { url: URL_OK, reference: REF_FULL, candidates: CANDS })).json();
  assert.equal(audioRequests.length, 0);
  assert.equal(r.via, 'reference');
  assert.deepEqual(readTranscript(r.runId).cues.map((c) => c.text), ['各位觀眾，', '大家好。', '今天談預算。']);
  assert.equal(readFileSync(path.join(dataDir, r.runId, 'reference.txt'), 'utf8'), REF_FULL);
  assert.deepEqual(readRun(r.runId).source.reference, { timestamps: true, punctuation: true });
});

test('transcript: a reference without timestamps is aligned to the transcribed audio and keeps its own text', async () => {
  reset();
  const ev = await events(await post(named, '/api/transcript', { url: URL_OK, reference: '各位觀眾，大家好。今天談預算。', candidates: CANDS }, true));
  const result = ev.find((e) => e.type === 'result').data;
  assert.ok(ev.some((e) => e.type === 'progress' && e.stage === 'align'));
  assert.equal(audioRequests.length, 1);
  assert.equal(result.via, 'cloud+reference');
  assert.deepEqual(readTranscript(result.runId).cues.map((c) => c.text), ['各位觀眾，', '大家好。', '今天談預算。']);
  assert.deepEqual(readRun(result.runId).source.reference, { timestamps: false, punctuation: true });
});

test('transcript: a reference with timestamps but no punctuation takes its marks from the transcribed audio', async () => {
  reset();
  const r = await (await post(named, '/api/transcript', { url: URL_OK, reference: '[00:00] 各位觀眾大家好\n[00:05] 今天談預算', candidates: CANDS })).json();
  assert.equal(audioRequests.length, 1);
  assert.equal(r.via, 'cloud+reference');
  const texts = readTranscript(r.runId).cues.map((c) => c.text);
  assert.equal(texts.join(''), '各位觀眾大家好，今天談預算。');
  assert.ok(texts.some((x) => x.endsWith('。')));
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
  const ev = await events(await post(named, '/api/transcript', { url: URL_OK, candidates: [] }, true));
  const err = ev.find((e) => e.type === 'error');
  assert.equal(err.status, 502);
  assert.match(err.error, /第 0–8 秒轉錄失敗.*500.*boom/);
  const runId = ev.find((e) => e.stage === 'run').runId;
  assert.equal(readRun(runId).stages.transcript.status, 'failed');
  assert.equal(audioRequests.length, 5, 'one try plus four retries');
  // 從這一步繼續：用紀錄裡存的網址和候選人重試，這次成功
  reset();
  const again = await events(await post(named, '/api/transcript', { runId }, true));
  assert.equal(again.find((e) => e.type === 'result').data.via, 'cloud');
  assert.equal(readRun(runId).stages.transcript.status, 'done');
});

test('transcript: closing the connection cancels the transcription and marks the step failed', async () => {
  reset();
  audioMode = 'slow';
  const ac = new AbortController();
  const res = await fetch(`${named}/api/transcript`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify({ url: URL_OK, candidates: [] }), signal: ac.signal });
  const reader = res.body.getReader();
  let runId;
  while (!runId) {
    const { value } = await reader.read();
    const line = new TextDecoder().decode(value).trim().split('\n').find((l) => l.includes('"run"'));
    if (line) runId = JSON.parse(line).runId;
  }
  await new Promise((r) => setTimeout(r, 300)); // 讓它進到辨識請求
  ac.abort();
  for (let i = 0; i < 60 && readRun(runId).stages.transcript.status === 'running'; i++) await new Promise((r) => setTimeout(r, 100));
  const st = readRun(runId).stages.transcript;
  assert.equal(st.status, 'failed');
  assert.match(st.error, /已取消/);
});

// ---- POST /api/speakers 沿用確認過的候選人 ----

const speakerCues = [{ text: '各位觀眾大家好，', start: 0 }, { text: '今天談預算。', start: 2 }];

test('speakers: the confirmed candidates are reused with no model call, edits included', async () => {
  reset();
  const edited = [{ name: '林志明', number: 1 }, { name: '手動加的人', number: null }];
  const t = await (await post(named, '/api/transcript', { url: URL_OK, candidates: edited, moderator: '王大明' })).json();
  chatRequests.length = 0;
  const r = await (await post(named, '/api/speakers', { runId: t.runId, videoId: 'abcdefghijk', cues: speakerCues })).json();
  assert.equal(chatRequests.length, 0, 'no model call to find candidates');
  assert.deepEqual(r.candidates.map((c) => [c.id, c.name, c.number]), [['c1', '林志明', 1], ['c2', '手動加的人', null]]);
  assert.equal(r.moderator, '王大明');
  assert.equal(r.warning, null);
});

test('speakers: a confirmed but empty list reads only the transcript opening, not the title and description again', async () => {
  reset();
  const t = await (await post(blank, '/api/transcript', { url: URL_OK, candidates: [] })).json();
  const r = await (await post(blank, '/api/speakers', { runId: t.runId, videoId: 'abcdefghijk', cues: [{ text: '各位好我是林志明還有陳美玲和張建國', start: 0 }, { text: '主持人王大明', start: 3 }] })).json();
  assert.equal(chatRequests.length, 1);
  assert.match(chatRequests[0], /逐字稿開頭/);
  assert.doesNotMatch(chatRequests[0], /歡迎收看/, 'the description is not sent again');
  assert.deepEqual(r.candidates.map((c) => c.name), ['林志明', '陳美玲', '張建國']);
});
