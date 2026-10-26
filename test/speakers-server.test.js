import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

const sample = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url)));
const truth = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url)));
// 範例資料的候選人：假的模型在「找候選人」時回這份名單；truth 用 c1..c3，順序同這裡
const cands = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, ...c }));

// 假的 OpenRouter：只剩「找候選人」的提示詞；mode 可切換成壞回應或 429
let mode = 'good';
let hits = 0;
const discoveryReplies = [];
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    hits++;
    if (mode === 'rate-limit' && hits <= 2) return res.writeHead(429).end('slow down');
    if (mode === 'garbage') return res.end(JSON.stringify({ choices: [{ message: { content: 'sorry, no json' } }] }));
    const messages = JSON.parse(body).messages;
    assert.match(messages[0].content, /找出「候選人是誰」/, '只有找候選人會呼叫模型，不會再有切分講者的呼叫');
    discoveryReplies.push(messages.at(-1).content);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ candidates: cands.map((c) => ({ name: c.name, number: c.number })), moderator: null }) } }] }));
  });
});

let proc;
let noKeyProc;
let base;
let noKeyBase;
const start = (env, port) =>
  new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', (d) => /localhost/.test(String(d)) && resolve(p));
    p.on('error', reject);
  });

before(async () => {
  await new Promise((r) => fake.listen(0, r));
  const fakeUrl = `http://127.0.0.1:${fake.address().port}/v1/chat/completions`;
  const free = () => 20000 + Math.floor(Math.random() * 20000);
  const [p1, p2] = [free(), free() + 1];
  proc = await start({ OPENROUTER_API_KEY: 'test', OPENROUTER_ENDPOINT: fakeUrl, OPENROUTER_MODEL: 'fake/model' }, p1);
  noKeyProc = await start({ OPENROUTER_API_KEY: '' }, p2);
  base = `http://localhost:${p1}`;
  noKeyBase = `http://localhost:${p2}`;
});
after(() => {
  proc?.kill();
  noKeyProc?.kill();
  fake.close();
});

const post = (url, body, ndjson = true) =>
  fetch(`${url}/api/speakers`, { method: 'POST', headers: { 'content-type': 'application/json', ...(ndjson ? { accept: 'application/x-ndjson' } : {}) }, body: JSON.stringify(body) });
const events = async (res) => (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
// 逐字稿的最後一段裡「林志明」被聽錯成「林志民」：現在不會再被校正（名字校正已移除）
const payload = {
  cues: sample.cues.map(({ text, start }, i) => ({ text: i === sample.cues.length - 2 ? `${text}林志民` : text, start })),
  candidates: [{ id: 'cX', name: '不該被採用' }], // 舊用戶端還會送 candidates：一律忽略
};

test('candidates are found by the server and everything starts as the host: no marks, no corrections, no model split', async () => {
  mode = 'good';
  discoveryReplies.length = 0;
  const ev = await events(await post(base, { ...payload, candidates: [{ id: 'zzz', name: '被忽略的人' }] })); // 請求裡的 candidates 一律忽略
  const result = ev.find((e) => e.type === 'result').data;
  assert.deepEqual(result.candidates.map((c) => c.name), cands.map((c) => c.name));
  assert.deepEqual(result.candidates.map((c) => c.id), ['c1', 'c2', 'c3']);
  assert.equal(result.tier, 2); // 沒有 videoId → 沒有標題和說明 → 看逐字稿開頭
  assert.match(discoveryReplies[0], /逐字稿開頭/);
  assert.equal(result.warning, null);
  assert.deepEqual(result.marks, []);
  assert.equal(result.speakers.length, sample.cues.length);
  assert.ok(result.speakers.every((x) => x === 'mod'));
  assert.deepEqual(result.segments.map((g) => [g.state, g.speaker, g.from, g.to, g.trimmed]), [[1, 'host', 0, sample.cues.length - 1, false]]);
  assert.deepEqual(result.corrections, []);
  assert.equal(result.trimmedSeconds, 0);
  assert.deepEqual(ev.filter((e) => e.type === 'progress').map((e) => e.stage), ['candidates']);
});

test('a missing key does not block: the step completes with no candidates and says why', async () => {
  const ev = await events(await post(noKeyBase, payload));
  const last = ev.at(-1);
  assert.equal(last.type, 'result');
  assert.deepEqual(last.data.candidates, []);
  assert.match(last.data.warning, /OPENROUTER_API_KEY/);
  assert.equal(last.data.speakers.length, sample.cues.length);
  const plain = await post(noKeyBase, payload, false);
  assert.equal(plain.status, 200);
});

test('malformed model output on every attempt completes with no candidates and a warning', async () => {
  mode = 'garbage';
  const ev = await events(await post(base, payload));
  const last = ev.at(-1);
  assert.equal(last.type, 'result');
  assert.deepEqual(last.data.candidates, []);
  assert.match(last.data.warning, /無法使用/);
});

test('bad input is rejected with 400', async () => {
  const r = await post(base, { cues: [] }, false);
  assert.equal(r.status, 400);
  const r2 = await post(base, { cues: [{ text: 'x' }] }, false);
  assert.equal(r2.status, 400);
});

test('no candidate anywhere in the text completes with no candidates and a warning', async () => {
  mode = 'good';
  const ev = await events(await post(base, { cues: [{ text: '今天天氣很好', start: 0 }, { text: '大家早安', start: 4 }] }));
  const last = ev.at(-1);
  assert.equal(last.type, 'result');
  assert.deepEqual(last.data.candidates, []);
  assert.match(last.data.warning, /找不到候選人/);
});

test('a rate-limited upstream is retried and the candidates are still found', { timeout: 30000 }, async () => {
  mode = 'rate-limit';
  hits = 0;
  const ev = await events(await post(base, payload));
  const last = ev.at(-1);
  assert.equal(last.type, 'result');
  assert.equal(last.data.candidates.length, 3);
  assert.ok(hits >= 3);
});
