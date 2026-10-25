import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

const sample = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url)));
const truth = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url)));
// 範例資料的候選人：假的模型在「找候選人」時回這份名單；truth 用 c1..c3，順序同這裡
const cands = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, ...c }));

// 假的 OpenRouter：找候選人的提示詞回候選人名單，切分的提示詞從 truth 算出 segments；mode 可切換成壞回應或 429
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
    const reply = (content) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }));
    };
    if (/找出「候選人是誰」/.test(messages[0].content)) {
      discoveryReplies.push(messages.at(-1).content);
      return reply({ candidates: cands.map((c) => ({ name: c.name, number: c.number })), moderator: null });
    }
    // 依 truth 組出 segments（c1..c3 → candidate_1..3，mod → host）
    const speakerOf = (t) => (t === 'mod' ? 'host' : `candidate_${t.slice(1)}`);
    const segments = [];
    for (let i = 0; i < truth.length; i++) {
      const sp = speakerOf(truth[i]);
      if (segments.length && segments.at(-1).speaker === sp) segments.at(-1).to = i;
      else segments.push({ speaker: sp, from: i, to: i, trimmed: false, reason: null });
    }
    reply({ segments, corrections: [{ from: '林志民', to: '林志明' }] });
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
// 候選人不用輸入。逐字稿最後一段裡「林志明」被聽錯成「林志民」，要被校正回候選人的正確寫法
const payload = {
  cues: sample.cues.map(({ text, start }, i) => ({ text: i === sample.cues.length - 2 ? `${text}林志民` : text, start })),
  candidates: [{ id: 'cX', name: '不該被採用' }], // 舊用戶端還會送 candidates：一律忽略
};

test('candidates are found by the server, the sample split matches the ground truth (stubbed model) and the corrections are reported', async () => {
  mode = 'good';
  discoveryReplies.length = 0;
  const ev = await events(await post(base, { ...payload, candidates: [{ id: 'zzz', name: '被忽略的人' }] })); // 請求裡的 candidates 一律忽略
  const result = ev.find((e) => e.type === 'result').data;
  assert.equal(result.speakers.length, truth.length);
  assert.equal(result.speakers.filter((s, i) => s === truth[i]).length, truth.length);
  assert.deepEqual(result.candidates.map((c) => c.name), cands.map((c) => c.name));
  assert.deepEqual(result.candidates.map((c) => c.id), ['c1', 'c2', 'c3']);
  assert.equal(result.tier, 2); // 沒有 videoId → 沒有標題和說明 → 看逐字稿開頭
  assert.match(discoveryReplies[0], /逐字稿開頭/);
  assert.deepEqual(result.segments.slice(0, 3).map((g) => [g.state, g.speaker]), [[1, 'host'], [2, 'candidate_1'], [3, 'host']]);
  assert.ok(result.segments.every((g, k) => g.state === k + 1 && g.time.end >= g.time.start));
  assert.equal(result.trimmedSeconds, 0);
  assert.equal(result.corrections[0].from, '林志民');
  assert.equal(result.corrections[0].to, '林志明');
  assert.ok(result.corrections[0].count > 0);
  const stages = ev.filter((e) => e.type === 'progress').map((e) => e.stage);
  assert.deepEqual(stages, ['candidates', 'speakers']);
});

test('a missing key is a 503-style error naming OPENROUTER_API_KEY', async () => {
  const ev = await events(await post(noKeyBase, payload));
  const err = ev.at(-1);
  assert.equal(err.type, 'error');
  assert.equal(err.status, 503);
  assert.match(err.error, /OPENROUTER_API_KEY/);
  const plain = await post(noKeyBase, payload, false);
  assert.equal(plain.status, 503);
});

test('malformed model output on every attempt fails the whole split', async () => {
  mode = 'garbage';
  const ev = await events(await post(base, payload));
  assert.equal(ev.at(-1).type, 'error');
  assert.ok(!ev.some((e) => e.type === 'result'));
});

test('bad input is rejected with 400', async () => {
  const r = await post(base, { cues: [] }, false);
  assert.equal(r.status, 400);
  const r2 = await post(base, { cues: [{ text: 'x' }] }, false);
  assert.equal(r2.status, 400);
});

test('no candidate anywhere in the text is a clear 502 and nothing is assigned', async () => {
  mode = 'good';
  const ev = await events(await post(base, { cues: [{ text: '今天天氣很好', start: 0 }, { text: '大家早安', start: 4 }] }));
  const err = ev.at(-1);
  assert.equal(err.type, 'error');
  assert.equal(err.status, 502);
  assert.match(err.error, /找不到候選人/);
  assert.ok(!ev.some((e) => e.type === 'result'));
});

test('a rate-limited upstream is retried and the split still succeeds', { timeout: 30000 }, async () => {
  mode = 'rate-limit';
  hits = 0;
  const ev = await events(await post(base, payload));
  assert.equal(ev.at(-1).type, 'result');
  assert.ok(hits >= 3);
});
