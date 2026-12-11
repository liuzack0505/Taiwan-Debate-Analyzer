// app-runtime「Development reloads keep running jobs」：npm run dev 時改了伺服器的檔案，
// 進行中的分析和轉錄照樣做完、進度一直看得到、也不會被標成中斷。
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basicAnswer } from './helpers/model-answers.ts';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, test } from 'vitest';
import { ROOT } from './helpers/app.ts';
import { splitUnitsOver } from './helpers/units.ts';

const tmp = mkdtempSync(path.join(tmpdir(), 'debate-devreload-'));
const dataDir = path.join(tmp, 'data');
const sample = JSON.parse(readFileSync(path.join(ROOT, 'static/sample.json'), 'utf8'));
const truth: string[] = JSON.parse(readFileSync(path.join(ROOT, 'scripts/sample-truth.json'), 'utf8'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 假的語音辨識：每段 1.2 秒才回
const fake = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    if (req.url === '/chat') {
      // 語言模型的請求（講者模型、分析的步驟）：最小的答案
      res.setHeader('content-type', 'application/json');
      return res.end(
        JSON.stringify({ choices: [{ message: { content: basicAnswer(JSON.parse(body).messages) ?? '{}' } }] }),
      );
    }
    await sleep(1200);
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        text: '大家好。',
        words: [...'大家好'].map((word, i) => ({ word, start: i * 0.2, end: i * 0.2 + 0.18 })),
        usage: { cost: 0 },
      }),
    );
  });
});

function wav(seconds: number) {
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
  const file = path.join(tmp, 'audio.wav');
  writeFileSync(file, Buffer.concat([h, pcm]));
  return file;
}

let dev: ChildProcess;
let base = '';
let log = '';
beforeAll(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  const audio = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/audio`;
  const port = 20000 + Math.floor(Math.random() * 20000);
  const env: Record<string, string | undefined> = {
    ...process.env,
    DATA_DIR: dataDir,
    TYPESAFE_API_KEY: '', // 逐句分類用關鍵字（不送 Jev）
    OPENROUTER_ENDPOINT: audio.replace(/\/audio$/, '/chat'),
    ANALYSIS_BATCH: '5',
    ANALYSIS_BATCH_DELAY_MS: '700',
    OPENROUTER_API_KEY: 'test',
    OPENROUTER_AUDIO_ENDPOINT: audio,
    DEBATE_TEST_AUDIO: wav(480), // 4 段
    DEBATE_TEST_META: JSON.stringify({ title: 't', description: '' }),
  };
  delete env.VITEST;
  dev = spawn(
    process.execPath,
    [
      path.join(ROOT, 'node_modules/vite/bin/vite.js'),
      'dev',
      '--port',
      String(port),
      '--strictPort',
      '--host',
      '127.0.0.1',
    ],
    { cwd: ROOT, env: env as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  dev.stdout!.on('data', (d) => (log += d));
  dev.stderr!.on('data', (d) => (log += d));
  for (let i = 0; i < 300 && !/Local:/.test(log); i++) await sleep(100);
  base = `http://127.0.0.1:${port}`;
  // 第一個請求才會載入伺服器的模組
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/config')).ok) break;
    } catch {}
    await sleep(200);
  }
}, 60000);
afterAll(() => {
  dev?.kill();
  fake.close();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = async (method: string, url: string, body?: unknown): Promise<{ status: number; body: any }> => {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

test('editing a server file while an analysis and a transcription run does not lose, stop or duplicate them', {
  timeout: 120000,
}, async () => {
  // 分析：範例資料加上標準答案的講者
  const id = (await api('POST', '/api/runs', { source: { kind: 'sample' } })).body.run.id;
  await api('PUT', `/api/runs/${id}/transcript`, { cues: sample.cues });
  const cs = sample.candidates.map((c: { name: string; number?: number }, i: number) => ({
    id: `c${i + 1}`,
    number: c.number ?? null,
    name: c.name,
  }));
  assert.equal((await api('PUT', `/api/runs/${id}/speakers`, { candidates: cs, speakers: truth })).status, 200);
  await splitUnitsOver(base, id); // 分析要先切好單位
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 202);
  // 轉錄：4 段，每段 1.2 秒
  const t = await api('POST', '/api/transcript', { url: 'https://youtu.be/abcdefghijk', candidates: [] });
  assert.equal(t.status, 202);
  const tid = t.body.runId;
  for (let i = 0; i < 100 && (await api('GET', `/api/runs/${id}/progress`)).body.progress?.done === undefined; i++)
    await sleep(100);

  // 改一個兩邊都會用到的伺服器檔案（內容一樣，只是存一次），讓 Vite 重新載入伺服器的模組
  const file = path.join(ROOT, 'src/lib/server/analysis/questions.ts');
  writeFileSync(file, readFileSync(file, 'utf8'));
  await sleep(1500);
  assert.match(log, /questions\.ts/, 'vite saw the change');

  // 重新載入之後：進度還看得到、還是同一份工作（再開始一次是 409）
  const live = (await api('GET', `/api/runs/${id}/progress`)).body;
  assert.equal(live.running, true);
  assert.equal(live.stage, 'analysis');
  assert.equal((await api('POST', `/api/runs/${id}/analysis`, {})).status, 409);
  const tlive = (await api('GET', `/api/runs/${tid}/progress`)).body;
  assert.equal(tlive.running, true);
  assert.equal(tlive.stage, 'transcript');
  assert.equal((await api('POST', '/api/transcript', { runId: tid })).status, 409);

  // 兩份工作都做完，沒有被標成中斷
  let a, tr;
  for (let i = 0; i < 400; i++) {
    a = (await api('GET', `/api/runs/${id}`)).body;
    tr = (await api('GET', `/api/runs/${tid}`)).body;
    if (a.run.stages.analysis.status !== 'running' && tr.run.stages.transcript.status !== 'running') break;
    await sleep(100);
  }
  assert.equal(a.run.stages.analysis.status, 'done', a.run.stages.analysis.error);
  assert.equal(a.analysis.complete, true);
  assert.equal(tr.run.stages.transcript.status, 'done', tr.run.stages.transcript.error);
  assert.equal(tr.transcript.cues.length, 4);
  assert.doesNotMatch(log, /上次中斷的步驟/);
});
