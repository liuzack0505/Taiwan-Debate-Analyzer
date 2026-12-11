import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basicAnswer } from './helpers/model-answers.ts';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { marksFromSpeakers } from '#lib/server/speakers/speaker-marks.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import { startApp, type RunningApp } from './helpers/app.ts';
import { splitUnitsOver } from './helpers/units.ts';

const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as {
  cues: Cue[];
  candidates: { name: string; number?: number | null }[];
};
const truth: string[] = JSON.parse(readFileSync(new URL('../scripts/sample-truth.json', import.meta.url), 'utf8'));
const dataDir = path.join(mkdtempSync(path.join(tmpdir(), 'debate-runs-server-')), 'data');

// 假的 OpenRouter：找候選人回範例資料的名字（模型只剩這個用途）；mode 可切換成壞回應或很慢
let mode = 'good';
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const reply = (obj: unknown) =>
      res.end(
        JSON.stringify({ choices: [{ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } }] }),
      );
    const basic = basicAnswer(JSON.parse(body || '{}').messages ?? []); // 分析的步驟：最小的答案
    if (basic) return reply(basic);
    if (mode === 'slow') await new Promise((r) => setTimeout(r, 15000));
    if (mode === 'garbage') return reply('sorry, no json');
    reply({ candidates: sample.candidates.map((c) => ({ name: c.name })), moderator: null }); // 只有找候選人會呼叫模型
  });
});

let app: RunningApp;
let base: string;
const start = (env: Record<string, string>) => startApp({ DATA_DIR: dataDir, ...env });
let fakeUrl: string;
const goodEnv = () => ({
  TYPESAFE_API_KEY: '' /* 逐句分類用關鍵字（不送 Jev）；語言模型送到假的 OpenRouter */,
  OPENROUTER_API_KEY: 'test',
  OPENROUTER_ENDPOINT: fakeUrl,
  OPENROUTER_MODEL: 'fake/model',
});
before(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  fakeUrl = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/chat/completions`;
  app = await start(goodEnv());
  base = app.url;
});
after(async () => {
  await app?.stop();
  fake.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = async (method: string, url: string, body?: unknown): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const waitStage = async (id: string, stage: string, status: string) => {
  for (let i = 0; i < 100; i++) {
    const st = (await api('GET', `/api/runs/${id}`)).body.run.stages[stage];
    if (st.status === status) return st;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${stage} 沒有變成 ${status}`);
};
const cues = sample.cues.map(({ text, start }) => ({ text, start }));
const file = (id: string, name: string) => path.join(dataDir, 'runs', id, name);

test('runs: create, list, read, validation and unknown ids', async () => {
  const bad = await api('POST', '/api/runs', { source: { kind: 'tv' } });
  assert.equal(bad.status, 400);
  const made = await api('POST', '/api/runs', { source: { kind: 'paste', title: '貼上的逐字稿' } });
  assert.equal(made.status, 200);
  const id = made.body.run.id;
  assert.ok(existsSync(file(id, 'run.json')));
  const list = await api('GET', '/api/runs');
  assert.ok(list.body.runs.some((r: { id: string }) => r.id === id));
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
  const result = (await api('POST', '/api/speakers', { runId: id, cues })).body; // 一般的 JSON 回應（不再串流）
  assert.equal(result.runId, id);
  const saved = JSON.parse(readFileSync(file(id, 'speakers.json'), 'utf8'));
  assert.equal(saved.speakers.length, sample.cues.length);
  assert.equal(saved.candidates.length, 3);
  assert.equal(saved.manual, true); // 沒有模型切分：一開始全部是主持人，由使用者標記
  assert.ok(saved.speakers.every((x: string) => x === 'mod'));
  let run = (await api('GET', `/api/runs/${id}`)).body.run;
  assert.equal(run.stages.speakers.status, 'done');
  assert.equal(run.candidates.length, 3); // 候選人在這一步才找出來，記回 run.json

  // 分析是伺服器背景工作：啟動回 202，之後讀狀態；不收瀏覽器送來的標記
  const raw = (method: string, url: string) =>
    fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: '{}' }).then(
      (r) => r.status,
    );
  assert.equal(await raw('PUT', `/api/runs/${id}/analysis`), 405); // 舊的寫入標記路由已移除（這個網址只剩 POST）
  assert.equal(await raw('PATCH', `/api/runs/${id}/stages/analysis`), 404);
  assert.equal(await raw('POST', '/api/classify'), 404);
  assert.equal((await api('PUT', `/api/runs/${id}/overrides`, { overrides: [] })).status, 409); // 還沒有分析結果
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, { mode: 'nope' })).status, 400);
  // 還沒有任何候選人的發言：不能分析
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 409);
  // 使用者標記換人點（這裡用範例的標準答案）
  const marks = marksFromSpeakers(truth);
  const assign = await api('PUT', `/api/runs/${id}/speakers`, { candidates: saved.candidates, marks });
  assert.equal(assign.status, 200);
  await splitUnitsOver(base, id); // 分析要先切好單位
  const started = await api('POST', `/api/runs/${id}/analysis`, {});
  assert.equal(started.status, 202);
  await waitStage(id, 'analysis', 'done');
  const analysis = JSON.parse(readFileSync(file(id, 'analysis.json'), 'utf8'));
  assert.equal(analysis.complete, true);
  assert.ok(analysis.labels.length > 0);
  assert.equal(analysis.candidates, undefined); // 分析檔不存候選人（在 speakers.json）
  assert.equal((await api('PUT', `/api/runs/${id}/overrides`, { overrides: 'oops' })).status, 400);
  assert.equal((await api('PUT', `/api/runs/${id}/overrides`, { overrides: [['s0', 'other']] })).status, 200);
  const after = JSON.parse(readFileSync(file(id, 'analysis.json'), 'utf8'));
  assert.deepEqual(after.overrides, [['s0', 'other']]);
  assert.deepEqual(after.labels, analysis.labels); // 改類別不動標記
  // 改細節：只收已知的欄位和值，只存 edits，標記和 overrides 不動
  for (const bad of [
    { s0: { topic: 'weather' } },
    { s0: { defenseType: 'lie' } },
    { s0: { target: 'zz' } },
    { s0: { function: 'attack' } },
    { s0: { topic: 'character', hasEvidence: true } },
    [],
    'x',
  ])
    assert.equal((await api('PUT', `/api/runs/${id}/overrides`, { edits: bad })).status, 400);
  assert.equal((await api('PUT', `/api/runs/${id}/overrides`, {})).status, 400);
  assert.equal(
    (await api('PUT', `/api/runs/${id}/overrides`, { edits: { s0: { topic: 'character', target: 'c2' } } })).status,
    200,
  );
  const edited = JSON.parse(readFileSync(file(id, 'analysis.json'), 'utf8'));
  assert.deepEqual(edited.edits, { s0: { topic: 'character', target: 'c2' } });
  assert.deepEqual(edited.overrides, [['s0', 'other']]);
  assert.deepEqual(edited.labels, analysis.labels);

  const changed = await api('PUT', `/api/runs/${id}/speakers`, { candidates: saved.candidates, marks: marks.slice(1) }); // 改動標記
  assert.equal(changed.status, 200);
  run = (await api('GET', `/api/runs/${id}`)).body.run;
  assert.equal(run.stages.analysis.status, 'pending');
  assert.ok(!existsSync(file(id, 'analysis.json')));
  assert.equal(run.stages.transcript.status, 'done');
});

test('speakers step: unusable model output completes with no candidates and a warning; unknown run ids are refused before any call', async () => {
  mode = 'garbage';
  const { body } = await api('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = body.run.id;
  const r = await api('POST', '/api/speakers', { runId: id, cues });
  assert.equal(r.status, 200);
  assert.match(r.body.warning, /無法使用/);
  const got = (await api('GET', `/api/runs/${id}`)).body;
  assert.equal(got.run.stages.speakers.status, 'done');
  assert.deepEqual(got.speakers.candidates, []);
  // 不存在的 runId：不去呼叫模型，直接 404 / 400
  const unknown = await api('POST', '/api/speakers', { runId: '00000000-0000-4000-8000-000000000000', cues });
  assert.equal(unknown.status, 404);
  const evil = await api('POST', '/api/speakers', { runId: '../x', cues });
  assert.equal(evil.status, 400);
  mode = 'good';
});

test('transcript step: a URL that is not a video makes no run, and a missing key does not stop the speaker step', async () => {
  const before = (await api('GET', '/api/runs')).body.runs.length;
  const r = await api('POST', '/api/transcript', { url: 'hello' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /YouTube/);
  assert.equal((await api('GET', '/api/runs')).body.runs.length, before);

  const noKey = await start({ OPENROUTER_API_KEY: '' });
  try {
    const nk = noKey.url;
    const made = await (
      await fetch(`${nk}/api/runs`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ source: { kind: 'paste' } }),
      })
    ).json();
    const res = await fetch(`${nk}/api/speakers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ runId: made.run.id, cues }),
    });
    const last = await res.json();
    assert.equal(res.status, 200);
    assert.match(last.warning, /OPENROUTER_API_KEY/);
    const got = await (await fetch(`${nk}/api/runs/${made.run.id}`)).json();
    assert.equal(got.run.stages.speakers.status, 'done');
    assert.deepEqual(got.speakers.candidates, []);
  } finally {
    await noKey.stop();
  }
});

test('a server killed in the middle of a step marks it failed (interrupted) when it restarts', {
  timeout: 60000,
}, async () => {
  mode = 'slow';
  const { body } = await api('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = body.run.id;
  const pending = fetch(`${base}/api/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ runId: id, cues }),
  }).catch(() => {});
  for (let i = 0; i < 50; i++) {
    const r = (await api('GET', `/api/runs/${id}`)).body.run;
    if (r.stages.speakers.status === 'running') break;
    await new Promise((res) => setTimeout(res, 100));
  }
  assert.equal((await api('GET', `/api/runs/${id}`)).body.run.stages.speakers.status, 'running');
  app.proc.kill('SIGKILL');
  await pending;
  await new Promise((r) => setTimeout(r, 300));
  mode = 'good';
  app = await start(goodEnv());
  base = app.url;
  const run = (await api('GET', `/api/runs/${id}`)).body.run;
  assert.equal(run.stages.speakers.status, 'failed');
  assert.match(run.stages.speakers.error, /中斷/);
});

test('sample runs may store their ready-made speakers; other sources may not', async () => {
  const mk = async (kind: string) => {
    const { body } = await api('POST', '/api/runs', { source: { kind } });
    await api('PUT', `/api/runs/${body.run.id}/transcript`, { cues: sample.cues });
    return body.run.id;
  };
  const sampleId = await mk('sample');
  const payload = {
    candidates: sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number, name: c.name })),
    speakers: truth,
  };
  assert.equal((await api('PUT', `/api/runs/${sampleId}/speakers`, { ...payload, speakers: ['mod'] })).status, 400); // 筆數不對
  const ok = await api('PUT', `/api/runs/${sampleId}/speakers`, payload);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.run.stages.speakers.status, 'done');
  assert.equal(ok.body.run.candidates.length, 3);
  assert.equal(JSON.parse(readFileSync(file(sampleId, 'speakers.json'), 'utf8')).speakers.length, truth.length);
  const pasteId = await mk('paste');
  assert.equal((await api('PUT', `/api/runs/${pasteId}/speakers`, payload)).status, 403);
});

test('analysis over HTTP: start returns 202 and runs without the client; a second start is 409; cancel keeps partial labels; continue finishes', async () => {
  const app2 = await start({
    MOCK: '1' /* 不送任何要付費的請求（不用專案 .env 裡的金鑰） */,
    ANALYSIS_BATCH: '5',
    ANALYSIS_BATCH_DELAY_MS: '250',
  });
  const b2 = app2.url;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = async (method: string, url: string, body?: unknown): Promise<{ status: number; body: any }> => {
    const res = await fetch(`${b2}${url}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wait = async (id: string, pred: (g: any) => boolean) => {
    for (let i = 0; i < 200; i++) {
      const g = (await call('GET', `/api/runs/${id}`)).body;
      if (pred(g)) return g;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('等不到');
  };
  try {
    const id = (await call('POST', '/api/runs', { source: { kind: 'sample' } })).body.run.id;
    await call('PUT', `/api/runs/${id}/transcript`, { cues: sample.cues });
    const cs = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
    assert.equal((await call('PUT', `/api/runs/${id}/speakers`, { candidates: cs, speakers: truth })).status, 200);

    await splitUnitsOver(base, id); // 分析要先切好單位
    assert.equal((await call('POST', `/api/runs/${id}/analysis`, {})).status, 202);
    assert.equal((await call('POST', `/api/runs/${id}/analysis`, {})).status, 409); // 已在進行中
    const running = await wait(id, (g) => g.analysis?.labels.length >= 5);
    assert.equal(running.run.stages.analysis.status, 'running');
    assert.ok(running.run.stages.analysis.progress.total > 5);
    // 輪詢用的進度只讀記憶體：跑的時候有進度，格式不對的編號是 400，不認得的編號只是「不在跑」
    const live = (await call('GET', `/api/runs/${id}/progress`)).body;
    assert.deepEqual([live.running, live.stage], [true, 'analysis']);
    assert.ok(live.progress.total > 5);
    assert.equal((await call('GET', '/api/runs/nope/progress')).status, 400);
    assert.deepEqual((await call('GET', '/api/runs/00000000-0000-4000-8000-000000000000/progress')).body, {
      running: false,
    });

    assert.equal((await call('POST', `/api/runs/${id}/analysis/cancel`)).status, 202);
    const stopped = await wait(id, (g) => g.run.stages.analysis.status === 'failed');
    assert.match(stopped.run.stages.analysis.error, /已取消/);
    assert.deepEqual((await call('GET', `/api/runs/${id}/progress`)).body, { running: false });
    assert.ok(stopped.analysis.labels.length >= 5);
    assert.equal((await call('POST', `/api/runs/${id}/analysis/cancel`)).status, 404); // 沒有在跑的工作

    assert.equal((await call('POST', `/api/runs/${id}/analysis`, { mode: 'continue' })).status, 202);
    const fin = await wait(id, (g) => g.run.stages.analysis.status === 'done');
    assert.equal(fin.analysis.complete, true);
    assert.ok(fin.analysis.labels.length > stopped.analysis.labels.length);
  } finally {
    await app2.stop();
  }
});
