import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { marksFromSpeakers } from '../lib/speakers.js';

const sample = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url)));
const truth = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url)));
const dataDir = path.join(mkdtempSync(path.join(tmpdir(), 'debate-rediscover-')), 'data');
const cues = sample.cues.map(({ text, start }) => ({ text, start }));
const cs = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name })); // c1..c3，順序同 truth

// 假的 OpenRouter：找候選人時回範例的三位；mode 'garbage' 時回不能用的內容
let mode = 'good';
const fake = createServer((req, res) => {
  req.on('data', () => {});
  req.on('end', () => {
    res.setHeader('content-type', 'application/json');
    const content = mode === 'garbage' ? 'sorry, no json' : JSON.stringify({ candidates: sample.candidates.map((c) => ({ name: c.name, number: c.number })), moderator: null });
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});

const procs = [];
let withKey;
let noKey;
const start = (env, port) =>
  new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, MOCK: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', (d) => /localhost/.test(String(d)) && resolve(p));
    p.on('error', reject);
    procs.push(p);
  });
before(async () => {
  await new Promise((r) => fake.listen(0, r));
  const fakeUrl = `http://127.0.0.1:${fake.address().port}/v1/chat/completions`;
  const free = 20000 + Math.floor(Math.random() * 20000);
  await start({ OPENROUTER_API_KEY: 'test', OPENROUTER_ENDPOINT: fakeUrl, OPENROUTER_MODEL: 'fake/model' }, free);
  await start({ OPENROUTER_API_KEY: '' }, free + 1);
  withKey = `http://localhost:${free}`;
  noKey = `http://localhost:${free + 1}`;
});
after(() => {
  procs.forEach((p) => p.kill());
  fake.close();
});

const api = async (base, method, url, body) => {
  const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const file = (id, name) => path.join(dataDir, id, name);
const readJson = (id, name) => JSON.parse(readFileSync(file(id, name), 'utf8'));
const waitStage = async (id, stage, status) => {
  for (let i = 0; i < 200; i++) {
    const st = (await api(withKey, 'GET', `/api/runs/${id}`)).body.run.stages[stage];
    if (st.status === status) return st;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${stage} 沒有變成 ${status}`);
};

// 在沒有金鑰的伺服器上建一筆：逐字稿存好、講者步驟完成但沒有任何候選人（金鑰是後來才設定的情況）
async function runWithoutKey() {
  const id = (await api(noKey, 'POST', '/api/runs', { source: { kind: 'paste' } })).body.run.id;
  assert.equal((await api(noKey, 'PUT', `/api/runs/${id}/transcript`, { cues })).status, 200);
  const r = await fetch(`${noKey}/api/speakers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ runId: id, cues }) });
  assert.equal(r.status, 200);
  assert.deepEqual(readJson(id, 'speakers.json').candidates, []);
  return id;
}
const rediscover = (base, id) => api(base, 'POST', `/api/runs/${id}/speakers/rediscover`);

test('a run loaded without a key gets its candidates after a rerun with the key', async () => {
  mode = 'good';
  const id = await runWithoutKey();
  const r = await rediscover(withKey, id);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.speakers.candidates.map((c) => c.name), cs.map((c) => c.name));
  assert.equal(r.body.addedCandidates, 3);
  assert.deepEqual(readJson(id, 'speakers.json').candidates.map((c) => c.id), ['c1', 'c2', 'c3']);
});

test('the rerun keeps the user candidates and marks and adds only new names', async () => {
  mode = 'good';
  const id = await runWithoutKey();
  const mine = [{ id: 'c1', name: cs[0].name, number: null }, { id: 'c9', name: '手動加的', number: null }];
  assert.equal((await api(withKey, 'PUT', `/api/runs/${id}/speakers`, { candidates: mine, marks: [{ cue: 3, speaker: 'c9' }] })).status, 200);
  const r = await rediscover(withKey, id);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.speakers.candidates.map((c) => [c.id, c.name]), [['c1', cs[0].name], ['c9', '手動加的'], ['c2', cs[1].name], ['c3', cs[2].name]]);
  assert.equal(r.body.addedCandidates, 2);
  assert.ok(r.body.speakers.marks.some((m) => m.cue === 3 && m.speaker === 'c9' && !m.suggested), 'the user mark is still there');
});

test('no key: 409 with how to fix it, and the run is not touched', async () => {
  const id = await runWithoutKey();
  const before = readFileSync(file(id, 'speakers.json'), 'utf8');
  const r = await rediscover(noKey, id);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /OPENROUTER_API_KEY.*重新啟動/);
  assert.equal(readFileSync(file(id, 'speakers.json'), 'utf8'), before);
});

test('discovery failure: 502 with the reason, and the run is not touched', async () => {
  const id = await runWithoutKey();
  const before = readFileSync(file(id, 'speakers.json'), 'utf8');
  const beforeRun = readFileSync(file(id, 'run.json'), 'utf8');
  mode = 'garbage';
  const r = await rediscover(withKey, id);
  mode = 'good';
  assert.equal(r.status, 502);
  assert.match(r.body.error, /無法使用/);
  assert.equal(readFileSync(file(id, 'speakers.json'), 'utf8'), before);
  assert.equal(readFileSync(file(id, 'run.json'), 'utf8'), beforeRun);
});

test('refused while an analysis is running, for the built-in sample, and for an unknown run', async () => {
  const id = await runWithoutKey();
  const run = readJson(id, 'run.json');
  run.stages.analysis = { status: 'running', startedAt: new Date().toISOString() };
  writeFileSync(file(id, 'run.json'), JSON.stringify(run));
  const r = await rediscover(withKey, id);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /分析進行中/);

  const sid = (await api(withKey, 'POST', '/api/runs', { source: { kind: 'sample' } })).body.run.id;
  await api(withKey, 'PUT', `/api/runs/${sid}/transcript`, { cues });
  assert.equal((await api(withKey, 'PUT', `/api/runs/${sid}/speakers`, { candidates: cs, speakers: truth })).status, 200);
  assert.equal((await rediscover(withKey, sid)).status, 403);
  assert.equal((await rediscover(withKey, '00000000-0000-4000-8000-000000000000')).status, 404);
});

// 有已完成的分析的一筆：marks 是範例的標準答案；only 指定只有哪幾位候選人（其餘的發言歸主持人）
async function runWithAnalysis(only = cs) {
  const id = (await api(withKey, 'POST', '/api/runs', { source: { kind: 'paste' } })).body.run.id;
  await api(withKey, 'PUT', `/api/runs/${id}/transcript`, { cues });
  const keep = new Set(only.map((c) => c.id));
  const marks = marksFromSpeakers(truth.map((x) => (x.startsWith('c') && !keep.has(x) ? 'mod' : x)));
  assert.equal((await api(withKey, 'PUT', `/api/runs/${id}/speakers`, { candidates: only, marks })).status, 200);
  assert.equal((await api(withKey, 'POST', `/api/runs/${id}/analysis`, {})).status, 202);
  await waitStage(id, 'analysis', 'done');
  return id;
}

test('nothing new: 200, nothing added, and the finished analysis is kept', async () => {
  mode = 'good';
  const id = await runWithAnalysis();
  const r = await rediscover(withKey, id);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.addedCandidates, r.body.skippedCandidates], [0, 0]);
  assert.equal(r.body.run.stages.analysis.status, 'done');
  assert.ok(existsSync(file(id, 'analysis.json')));
});

test('a changed assignment discards the finished analysis', async () => {
  mode = 'good';
  const id = await runWithAnalysis(cs.slice(0, 2));
  const r = await rediscover(withKey, id);
  assert.equal(r.status, 200);
  assert.equal(r.body.addedCandidates, 1);
  assert.equal(r.body.run.stages.analysis.status, 'pending');
  assert.ok(!existsSync(file(id, 'analysis.json')));
});
