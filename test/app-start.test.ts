import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, expect, test } from 'vitest';
import { ROOT, startApp } from './helpers/app.ts';

const run = promisify(execFile);

test('pnpm start without a build stops and says to run pnpm run build', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'start-nobuild-'));
  mkdirSync(path.join(dir, 'scripts'));
  copyFileSync(path.join(ROOT, 'scripts', 'start.mjs'), path.join(dir, 'scripts', 'start.mjs'));
  try {
    const err = await run(process.execPath, [path.join(dir, 'scripts', 'start.mjs')], { cwd: dir }).then(
      () => null,
      (e) => e,
    );
    expect(err).not.toBeNull();
    expect(err.code).toBe(1);
    expect(err.stderr).toContain('pnpm run build');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const apps: Awaited<ReturnType<typeof startApp>>[] = [];
afterAll(async () => {
  for (const a of apps) await a.stop();
});

test('after a build, pnpm start serves the page and static files on PORT', async () => {
  const app = await startApp();
  apps.push(app);
  const page = await fetch(app.url + '/');
  expect(page.status).toBe(200);
  const html = await page.text();
  expect(html).toContain('lang="zh-Hant-TW"');
  expect(html).toContain('政見發表會逐句分析');
  const sample = await fetch(app.url + '/sample.json');
  expect(sample.status).toBe(200);
  expect((await sample.json()).cues.length).toBeGreaterThan(50);
});
