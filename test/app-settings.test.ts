// app-runtime：設定從 .env 讀（環境變數優先）
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';

const dirs: string[] = [];
const apps: RunningApp[] = [];
afterAll(async () => {
  for (const a of apps) await a.stop();
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

// 在一個暫存資料夾執行網站（它就是 .env 和 data/ 的位置）；金鑰相關的變數先從環境拿掉，只看 .env
const KEYS = {
  TYPESAFE_API_KEY: undefined,
  OPENROUTER_API_KEY: undefined,
  OPENROUTER_MODEL: undefined,
  JEV_MODEL: undefined,
  MOCK: undefined,
  DATA_DIR: undefined,
};
async function appIn(dotenv: string | null, env: Record<string, string | undefined> = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'debate-settings-'));
  dirs.push(dir);
  if (dotenv !== null) writeFileSync(path.join(dir, '.env'), dotenv);
  const app = await startApp({ ...KEYS, ...env }, { cwd: dir });
  apps.push(app);
  return app;
}
const config = async (app: RunningApp) => (await fetch(app.url + '/api/config')).json();

test('keys in .env after a build: not mock mode, and the speaker search is available', async () => {
  const app = await appIn('TYPESAFE_API_KEY=test-jev\nOPENROUTER_API_KEY=test-or\nJEV_MODEL=jev-from-file\n');
  const c = await config(app);
  expect(c.mode).toBe('jev');
  expect(c.model).toBe('jev-from-file');
  expect(c.speakers).toEqual({ available: true, model: 'anthropic/claude-haiku-5.5' });
  expect(c.exchanges).toEqual({ model: 'anthropic/claude-haiku-5.5' }); // 有兩把金鑰：找交鋒問模型
  expect('maxLinkCandidates' in c).toBe(false);
});

test('no Jev key: mock mode, as before', async () => {
  const app = await appIn('OPENROUTER_API_KEY=test-or\n');
  const c = await config(app);
  expect(c.mode).toBe('mock');
  expect(c.model).toBe(null);
});

test('a value in the environment wins over the same value in .env', async () => {
  const app = await appIn('TYPESAFE_API_KEY=test-jev\nJEV_MODEL=jev-from-file\n', { JEV_MODEL: 'jev-from-env' });
  expect((await config(app)).model).toBe('jev-from-env');
});

test('no .env at all: mock mode and no speaker search', async () => {
  const app = await appIn(null);
  const c = await config(app);
  expect(c.mode).toBe('mock');
  expect(c.speakers.available).toBe(false);
  expect(c.exchanges).toEqual({ model: null }); // 模擬的角色，不送請求
});

// 請求內容上限（8 MB）在 speakers-server.test.ts 用 6,000 段的逐字稿測
