// 測試用：在隨機的埠啟動建置好的網站（npm start 用的同一支 scripts/start.mjs），等它開始接受連線。
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');

export interface RunningApp {
  url: string;
  proc: ChildProcess;
  log: () => string;
  stop: () => Promise<void>;
}

// env 裡值是 undefined 的變數會從子行程的環境拿掉；cwd 是執行的資料夾（它的 .env 會被讀進來）
export async function startApp(
  env: Record<string, string | undefined> = {},
  { cwd = ROOT }: { cwd?: string } = {},
): Promise<RunningApp> {
  const port = 20000 + Math.floor(Math.random() * 20000);
  // 設定頁存的值寫到暫存的 .env：測試絕對不會改到專案真的 .env（測試自己給 SETTINGS_ENV_FILE 就用它的）
  const settingsFile = path.join(mkdtempSync(path.join(tmpdir(), 'debate-settings-env-')), '.env');
  const childEnv: Record<string, string | undefined> = {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    SETTINGS_ENV_FILE: settingsFile,
    ...env,
  };
  delete childEnv.VITEST; // 子行程是真的網站，不是測試
  for (const k of Object.keys(childEnv)) if (childEnv[k] === undefined) delete childEnv[k];
  const proc = spawn(process.execPath, [path.join(ROOT, 'scripts', 'start.mjs')], {
    cwd,
    env: childEnv as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  proc.stdout!.on('data', (d) => (out += d));
  proc.stderr!.on('data', (d) => (out += d));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`伺服器沒有啟動：\n${out}`)), 20000);
    const check = () => {
      if (/Listening on/.test(out)) {
        clearTimeout(timer);
        resolve();
      }
    };
    proc.stdout!.on('data', check);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`伺服器結束了（${code}）：\n${out}`));
    });
  });
  return {
    url: `http://127.0.0.1:${port}`,
    proc,
    log: () => out,
    stop: () =>
      new Promise((resolve) => {
        if (proc.exitCode !== null) return resolve();
        proc.once('exit', () => resolve());
        proc.kill();
      }),
  };
}
