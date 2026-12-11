import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basicAnswer } from './helpers/model-answers.ts';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';
import { splitUnitsOver } from './helpers/units.ts';

const sample = JSON.parse(readFileSync(new URL('../static/sample.json', import.meta.url), 'utf8')) as {
  cues: { text: string; start: number }[];
  candidates: { name: string; number?: number | null }[];
  speakers: string[];
};
const dataDir = path.join(mkdtempSync(path.join(tmpdir(), 'debate-summary-server-')), 'data');
const cs = sample.candidates.map((c, i) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));

// 假的 OpenRouter：政見摘要的請求引用第一個句子編號；delay 讓請求慢下來，才有辦法在進行中測試
let delay = 0;
let requests = 0;
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const messages = JSON.parse(body).messages;
    const basic = basicAnswer(messages); // 分析的步驟：最小的答案，不算在政見摘要的請求裡
    if (basic) return res.end(JSON.stringify({ choices: [{ message: { content: basic } }] }));
    requests++;
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const user: string = messages[1].content;
    const first = /^(s\d+)\|/m.exec(user)?.[1];
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                directions: [{ title: '方向', ideas: [{ text: '一項主張', sentenceIds: first ? [first] : [] }] }],
              }),
            },
          },
        ],
      }),
    );
  });
});

let app: RunningApp;
before(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  const url = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1/chat/completions`;
  app = await startApp({
    DATA_DIR: dataDir,
    TYPESAFE_API_KEY: '' /* 逐句分類用關鍵字（不送 Jev）；語言模型送到假的 OpenRouter */,
    ANALYSIS_BATCH: '50',
    OPENROUTER_API_KEY: 'test',
    OPENROUTER_ENDPOINT: url,
    OPENROUTER_MODEL: 'fake/model',
  });
});
after(async () => {
  await app.stop();
  fake.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = async (method: string, url: string, body?: unknown): Promise<{ status: number; body: any }> => {
  const res = await fetch(`${app.url}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const waitStage = async (id: string, stage: string, status: string) => {
  for (let i = 0; i < 300; i++) {
    const st = (await api('GET', `/api/runs/${id}`)).body.run.stages[stage];
    if (st.status === status) return st;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${stage} 沒有變成 ${status}`);
};

// 範例資料：自帶候選人和講者，用模擬的 Jev 分析到完成
async function analysedRun() {
  const id = (await api('POST', '/api/runs', { source: { kind: 'sample' } })).body.run.id;
  await api('PUT', `/api/runs/${id}/transcript`, { cues: sample.cues });
  await api('PUT', `/api/runs/${id}/speakers`, { candidates: cs, speakers: sample.speakers });
  await splitUnitsOver(app.url, id); // 分析要先切好單位
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 202);
  await waitStage(id, 'analysis', 'done');
  return id;
}

test('status codes: bad id 400, unknown run 404, analysis not done 409, bad mode 400', async () => {
  assert.equal((await api('POST', '/api/runs/not-a-uuid/summary')).status, 400);
  assert.equal((await api('POST', '/api/runs/00000000-0000-4000-8000-000000000000/summary')).status, 404);
  const id = (await api('POST', '/api/runs', { source: { kind: 'sample' } })).body.run.id;
  assert.equal((await api('POST', `/api/runs/${id}/summary`)).status, 409); // 還沒有分析
  const done = await analysedRun();
  assert.equal((await api('POST', `/api/runs/${done}/summary`, { mode: 'nope' })).status, 400);
  assert.equal((await api('POST', `/api/runs/${done}/summary/cancel`)).status, 404); // 沒有在跑
  assert.equal((await api('POST', '/api/runs/not-a-uuid/summary/cancel')).status, 404);
});

test('the summary is made on request, reported as the fourth step, and returned with the run', async () => {
  delay = 0;
  const id = await analysedRun();
  const before = (await api('GET', `/api/runs/${id}`)).body;
  assert.equal(before.run.stages.summary.status, 'pending');
  assert.equal(before.summary, null);
  requests = 0;
  const r = await api('POST', `/api/runs/${id}/summary`, {});
  assert.equal(r.status, 202);
  assert.equal(r.body.run.stages.summary.status, 'running');
  await waitStage(id, 'summary', 'done');
  const g = (await api('GET', `/api/runs/${id}`)).body;
  assert.equal(g.run.stages.analysis.status, 'done');
  assert.ok(g.summary.candidates.length === 3);
  assert.ok(g.summary.candidates.some((c: { directions: unknown[] }) => c.directions.length));
  assert.ok(requests >= 1 && requests <= 3);
  assert.deepEqual(g.analysis.labels, before.analysis.labels); // 分析沒有被動到
  assert.deepEqual((await api('GET', `/api/runs/${id}/progress`)).body, { running: false });
});

test('while a summary runs: progress is reported, other changes are refused, and cancel stops it', async () => {
  delay = 2500; // 候選人同時做，所有請求一起等這麼久；要比下面這幾個請求加起來的時間長
  const id = await analysedRun();
  assert.equal((await api('POST', `/api/runs/${id}/summary`, {})).status, 202);
  const p = (await api('GET', `/api/runs/${id}/progress`)).body;
  assert.equal(p.running, true);
  assert.equal(p.stage, 'summary');
  assert.equal(p.progress.phase, 'summary');
  assert.equal(p.progress.total, 3);
  assert.equal((await api('POST', `/api/runs/${id}/summary`, {})).status, 409); // 已經在跑
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 409); // 分析不能重跑
  const put = await api('PUT', `/api/runs/${id}/speakers`, { candidates: cs, marks: [] });
  assert.equal(put.status, 409);
  assert.match(put.body.error, /「政見摘要」進行中/);
  assert.equal((await api('POST', `/api/runs/${id}/speakers/rediscover`)).status, 403); // 範例資料不能重新找（先擋掉）
  assert.equal((await api('POST', `/api/runs/${id}/summary/cancel`)).status, 202);
  const st = await waitStage(id, 'summary', 'failed');
  assert.equal(st.error, '已取消');
  assert.equal((await api('GET', `/api/runs/${id}`)).body.run.stages.analysis.status, 'done');
  delay = 0;
});

test('restarting the analysis after the summary is done removes the summary and sets the step pending', async () => {
  delay = 0;
  const id = await analysedRun();
  await api('POST', `/api/runs/${id}/summary`, {});
  await waitStage(id, 'summary', 'done');
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 202);
  await waitStage(id, 'analysis', 'done');
  const g = (await api('GET', `/api/runs/${id}`)).body;
  assert.equal(g.run.stages.summary.status, 'pending');
  assert.equal(g.summary, null);
});
