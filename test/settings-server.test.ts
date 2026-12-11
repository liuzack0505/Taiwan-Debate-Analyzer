// 設定的路由：金鑰不會出現在任何回應、不合法的值被拒絕、存了寫進 .env 也馬上生效；「測試連線」問假的 OpenRouter
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'debate-settings-server-'));
const envFile = path.join(dir, '.env');
writeFileSync(envFile, '# 測試用\nOPENROUTER_API_KEY=sk-or-good-3f9a\n');

// 假的 OpenRouter 金鑰資訊：只認 sk-or-good-3f9a
const fake = createServer((req, res) => {
  res.statusCode = req.headers.authorization === 'Bearer sk-or-good-3f9a' ? 200 : 401;
  res.end('{}');
});
let app: RunningApp;
before(async () => {
  await new Promise<void>((r) => fake.listen(0, r));
  app = await startApp(
    {
      SETTINGS_ENV_FILE: envFile,
      OPENROUTER_API_KEY: 'sk-or-good-3f9a',
      TYPESAFE_API_KEY: undefined,
      MOCK: '1',
      OPENROUTER_KEY_ENDPOINT: `http://127.0.0.1:${(fake.address() as AddressInfo).port}/key`,
      DATA_DIR: path.join(dir, 'data'),
    },
    { cwd: dir },
  ); // 在暫存資料夾跑：不會讀到專案真的 .env
});
after(async () => {
  await app?.stop();
  fake.close();
});

const call = async (method: string, url: string, body?: unknown) => {
  const r = await fetch(`${app.url}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, text, json: JSON.parse(text) };
};

test('GET gives the settings with keys only as set and last 4 characters', async () => {
  const r = await call('GET', '/api/settings');
  assert.equal(r.status, 200);
  assert.ok(!r.text.includes('sk-or-good'), 'the key is not in the response');
  assert.deepEqual(r.json.values.OPENROUTER_API_KEY, { set: true, last4: '3f9a', default: null });
  assert.equal(r.json.values.TYPESAFE_API_KEY.set, false);
  assert.equal(r.json.values.ANALYSIS_BATCH.value, 20);
  assert.ok(r.json.settings.some((d: { env: string }) => d.env === 'CHUNK_SECONDS'));
});

test('PUT refuses a bad value and saves nothing; a good save goes to .env, the next GET and /api/config', async () => {
  const bad = await call('PUT', '/api/settings', { ANALYSIS_BATCH: 30, CONTEXT_BEFORE: 99 });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /每句附上的前文/);
  assert.ok(!readFileSync(envFile, 'utf8').includes('ANALYSIS_BATCH'));
  const ok = await call('PUT', '/api/settings', {
    ANALYSIS_BATCH: 30,
    LOW_CONFIDENCE: 60,
    TYPESAFE_API_KEY: 'ts-secret-7777',
  });
  assert.equal(ok.status, 200);
  assert.ok(!ok.text.includes('ts-secret'));
  assert.deepEqual(ok.json.values.TYPESAFE_API_KEY, { set: true, last4: '7777', default: null });
  const env = readFileSync(envFile, 'utf8');
  assert.match(env, /^# 測試用$/m);
  assert.match(env, /^ANALYSIS_BATCH=30$/m);
  assert.match(env, /^TYPESAFE_API_KEY=ts-secret-7777$/m);
  assert.equal((await call('GET', '/api/settings')).json.values.ANALYSIS_BATCH.value, 30);
  assert.equal((await call('GET', '/api/config')).json.lowConfidence, 0.6);
});

test('the connection test checks the typed key, or the saved one, with OpenRouter and never echoes it', async () => {
  const saved = await call('POST', '/api/settings/test', {});
  assert.equal(saved.json.state, 'ok');
  const wrong = await call('POST', '/api/settings/test', { key: 'sk-or-wrong' });
  assert.equal(wrong.json.state, 'invalid');
  assert.ok(!wrong.text.includes('sk-or-wrong'));
  assert.ok(wrong.json.at);
});
