import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const sample = JSON.parse(readFileSync(new URL('../public/sample.json', import.meta.url)));
const truth = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url)));
const dataDir = path.join(mkdtempSync(path.join(tmpdir(), 'debate-runs-server-')), 'data');

// 假的 OpenRouter：找候選人回範例資料的名字，切分講者從 truth 組 segments；mode 可切換成壞回應或很慢
let mode = 'good';
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const messages = JSON.parse(body).messages;
    const reply = (obj) => res.end(JSON.stringify({ choices: [{ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } }] }));
    if (/找出「候選人是誰」/.test(messages[0].content)) return reply({ candidates: sample.candidates.map((c) => ({ name: c.name })), moderator: null });
    if (mode === 'garbage') return reply('sorry, no json');
    if (mode === 'slow') await new Promise((r) => setTimeout(r, 15000));
    const segments = [];
    for (let i = 0; i < truth.length; i++) {
      const sp = truth[i] === 'mod' ? 'host' : `candidate_${truth[i].slice(1)}`;
      if (segments.length && segments.at(-1).speaker === sp) segments.at(-1).to = i;
      else segments.push({ speaker: sp, from: i, to: i, trimmed: false, reason: null });
    }
    reply({ segments, corrections: [] });
  });
});

let proc;
let base;
let port;
const start = (env, p) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(p), DATA_DIR: dataDir, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => /localhost/.test(String(d)) && resolve(child));
    child.on('error', reject);
  });
let fakeUrl;
before(async () => {
  await new Promise((r) => fake.listen(0, r));
  fakeUrl = `http://127.0.0.1:${fake.address().port}/v1/chat/completions`;
  port = 20000 + Math.floor(Math.random() * 20000);
  proc = await start({ OPENROUTER_API_KEY: 'test', OPENROUTER_ENDPOINT: fakeUrl, OPENROUTER_MODEL: 'fake/model' }, port);
  base = `http://localhost:${port}`;
});
after(() => {
  proc?.kill();
  fake.close();
});

const api = async (method, url, body) => {
  const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const ndjson = async (url, body) => {
  const res = await fetch(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify(body) });
  return (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
};
const cues = sample.cues.map(({ text, start }) => ({ text, start }));
const file = (id, name) => path.join(dataDir, id, name);

test('runs: create, list, read, validation and unknown ids', async () => {
  const bad = await api('POST', '/api/runs', { source: { kind: 'tv' } });
  assert.equal(bad.status, 400);
  const made = await api('POST', '/api/runs', { source: { kind: 'paste', title: '貼上的逐字稿' } });
  assert.equal(made.status, 200);
  const id = made.body.run.id;
  assert.ok(existsSync(file(id, 'run.json')));
  const list = await api('GET', '/api/runs');
  assert.ok(list.body.runs.some((r) => r.id === id));
  const got = await api('GET', `/api/runs/${id}`);
  assert.equal(got.body.run.stages.transcript.status, 'pending');
  assert.equal(got.body.transcript, null);
  assert.equal((await api('GET', '/api/runs/00000000-0000-4000-8000-000000000000')).status, 404);
  assert.equal((await api('GET', '/api/runs/..%2Fserver.js')).status, 400);
  assert.equal((await api('PUT', '/api/runs/..%2Fserver.js/transcript', { cues })).status, 400);
});

test('paste/sample sources: PUT transcript validates the cues and marks the step done', async () => {
  const { body } = await api('POST', '/api/runs', { source: { kind: 'sample' } });
  const id = body.run.id;
  assert.equal((await api('PUT', `/api/runs/${id}/transcript`, { cues: [] })).status, 400);
  assert.equal((await api('PUT', `/api/runs/${id}/transcript`, { cues: [{ text: 'x' }] })).status, 400);
  const ok = await api('PUT', `/api/runs/${id}/transcript`, { title: '範例', cues: sample.cues });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.run.stages.transcript.status, 'done');
  assert.equal(ok.body.run.source.title, '範例');
  assert.equal(JSON.parse(readFileSync(file(id, 'transcript.json'), 'utf8')).cues.length, sample.cues.length);
});

test('speakers step: success saves speakers.json and candidates; analysis is saved and then reset by a re-split', async () => {
  mode = 'good';
  const { body } = await api('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = body.run.id;
  await api('PUT', `/api/runs/${id}/transcript`, { cues: sample.cues });
  const ev = await ndjson('/api/speakers', { runId: id, cues });
  const result = ev.find((e) => e.type === 'result').data;
  assert.equal(result.runId, id);
  const saved = JSON.parse(readFileSync(file(id, 'speakers.json'), 'utf8'));
  assert.equal(saved.speakers.length, truth.length);
  assert.equal(saved.candidates.length, 3);
  assert.equal(saved.model, 'fake/model');
  let run = (await api('GET', `/api/runs/${id}`)).body.run;
  assert.equal(run.stages.speakers.status, 'done');
  assert.equal(run.candidates.length, 3); // 候選人在這一步才找出來，記回 run.json

  // 分析：開始、完成、存檔；格式不對 → 400
  assert.equal((await api('PATCH', `/api/runs/${id}/stages/analysis`, { status: 'running' })).body.run.stages.analysis.status, 'running');
  assert.equal((await api('PATCH', `/api/runs/${id}/stages/analysis`, { status: 'done' })).status, 400);
  assert.equal((await api('PUT', `/api/runs/${id}/analysis`, { labels: 'oops' })).status, 400);
  const labels = [['s0', { function: 'acclaim' }], ['s1', { function: 'attack' }]];
  const done = await api('PUT', `/api/runs/${id}/analysis`, { candidates: result.candidates, labels, links: [['s1', 's0']], overrides: [['s0', 'other']], meta: { model: 'x' } });
  assert.equal(done.body.run.stages.analysis.status, 'done');
  assert.deepEqual(JSON.parse(readFileSync(file(id, 'analysis.json'), 'utf8')).labels, labels);

  await ndjson('/api/speakers', { runId: id, cues }); // 重新切分
  run = (await api('GET', `/api/runs/${id}`)).body.run;
  assert.equal(run.stages.analysis.status, 'pending');
  assert.ok(!existsSync(file(id, 'analysis.json')));
  assert.equal(run.stages.transcript.status, 'done');
});

test('speakers step: a failed model call is recorded as failed with the error and saves nothing', async () => {
  mode = 'garbage';
  const { body } = await api('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = body.run.id;
  const ev = await ndjson('/api/speakers', { runId: id, cues });
  assert.equal(ev.at(-1).type, 'error');
  const got = (await api('GET', `/api/runs/${id}`)).body;
  assert.equal(got.run.stages.speakers.status, 'failed');
  assert.match(got.run.stages.speakers.error, /無法使用/);
  assert.equal(got.speakers, null);
  // 不存在的 runId：不去呼叫模型，直接 404 / 400
  const unknown = await ndjson('/api/speakers', { runId: '00000000-0000-4000-8000-000000000000', cues });
  assert.equal(unknown.at(-1).status, 404);
  const evil = await ndjson('/api/speakers', { runId: '../x', cues });
  assert.equal(evil.at(-1).status, 400);
  mode = 'good';
});

test('transcript step: a URL that is not a video makes no run, and a missing key is recorded as a failed step', async () => {
  const before = (await api('GET', '/api/runs')).body.runs.length;
  const ev = await ndjson('/api/transcript', { url: 'hello' });
  assert.equal(ev.at(-1).type, 'error');
  assert.equal(ev.at(-1).status, 400);
  assert.equal((await api('GET', '/api/runs')).body.runs.length, before);

  const noKey = await start({ OPENROUTER_API_KEY: '' }, port + 1);
  try {
    const nk = `http://localhost:${port + 1}`;
    const made = await (await fetch(`${nk}/api/runs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: { kind: 'paste' } }) })).json();
    const res = await fetch(`${nk}/api/speakers`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify({ runId: made.run.id, cues }) });
    const last = (await res.text()).trim().split('\n').map((l) => JSON.parse(l)).at(-1);
    assert.equal(last.status, 503);
    const got = await (await fetch(`${nk}/api/runs/${made.run.id}`)).json();
    assert.equal(got.run.stages.speakers.status, 'failed');
    assert.match(got.run.stages.speakers.error, /OPENROUTER_API_KEY/);
  } finally {
    noKey.kill();
  }
});

test('a server killed in the middle of a step marks it failed (interrupted) when it restarts', { timeout: 60000 }, async () => {
  mode = 'slow';
  const { body } = await api('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = body.run.id;
  const pending = fetch(`${base}/api/speakers`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify({ runId: id, cues }) }).catch(() => {});
  for (let i = 0; i < 50; i++) {
    const r = (await api('GET', `/api/runs/${id}`)).body.run;
    if (r.stages.speakers.status === 'running') break;
    await new Promise((res) => setTimeout(res, 100));
  }
  assert.equal((await api('GET', `/api/runs/${id}`)).body.run.stages.speakers.status, 'running');
  proc.kill('SIGKILL');
  await pending;
  await new Promise((r) => setTimeout(r, 300));
  mode = 'good';
  proc = await start({ OPENROUTER_API_KEY: 'test', OPENROUTER_ENDPOINT: fakeUrl, OPENROUTER_MODEL: 'fake/model' }, port);
  const run = (await api('GET', `/api/runs/${id}`)).body.run;
  assert.equal(run.stages.speakers.status, 'failed');
  assert.match(run.stages.speakers.error, /中斷/);
});

test('sample runs may store their ready-made speakers; other sources may not', async () => {
  const mk = async (kind) => {
    const { body } = await api('POST', '/api/runs', { source: { kind } });
    await api('PUT', `/api/runs/${body.run.id}/transcript`, { cues: sample.cues });
    return body.run.id;
  };
  const sampleId = await mk('sample');
  const payload = { candidates: sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number, name: c.name })), speakers: truth };
  assert.equal((await api('PUT', `/api/runs/${sampleId}/speakers`, { ...payload, speakers: ['mod'] })).status, 400); // 筆數不對
  const ok = await api('PUT', `/api/runs/${sampleId}/speakers`, payload);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.run.stages.speakers.status, 'done');
  assert.equal(ok.body.run.candidates.length, 3);
  assert.equal(JSON.parse(readFileSync(file(sampleId, 'speakers.json'), 'utf8')).speakers.length, truth.length);
  const pasteId = await mk('paste');
  assert.equal((await api('PUT', `/api/runs/${pasteId}/speakers`, payload)).status, 403);
});
