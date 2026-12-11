// 公開網站的建置：輸出的靜態檔案、每筆發佈的分析一頁、examples 的複本，而且沒有本機網站的 API 或程式碼
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll as before, test } from 'vitest';
import { FIXTURE_IDS, writeExamples } from './helpers/examples.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const out = path.join(mkdtempSync(path.join(tmpdir(), 'debate-public-out-')), 'site');
const examples = writeExamples();

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) =>
    statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)],
  );

before(() => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-public.mjs')], {
    cwd: ROOT,
    env: { ...process.env, EXAMPLES_DIR: examples, PUBLIC_OUT: out },
    stdio: 'pipe',
  });
}, 180000);

test('the output has the home page, a page for each published analysis, the 404 fallback and a copy of the examples', () => {
  assert.ok(existsSync(path.join(out, 'index.html')));
  for (const id of FIXTURE_IDS) {
    assert.ok(existsSync(path.join(out, 'a', id, 'index.html')), `page of ${id}`);
    assert.ok(existsSync(path.join(out, 'a', id, 'explore', 'index.html')), `explore page of ${id}`);
    assert.ok(existsSync(path.join(out, 'examples', `${id}.json`)));
  }
  assert.ok(existsSync(path.join(out, 'examples', 'index.json')));
  assert.ok(existsSync(path.join(out, '404.html')));
  assert.equal(
    readFileSync(path.join(out, 'examples', 'index.json'), 'utf8'),
    readFileSync(path.join(examples, 'index.json'), 'utf8'),
  );
});

test('the pages are prerendered with their data', () => {
  assert.match(readFileSync(path.join(out, 'index.html'), 'utf8'), /政見發表會逐句分析/);
  assert.match(readFileSync(path.join(out, 'a', FIXTURE_IDS[0], 'index.html'), 'utf8'), /新港市長候選人電視政見發表會/);
});

test('nothing of the local app is in the build: no API address, no server code, no sample data', () => {
  const files = walk(out);
  assert.ok(!files.some((f) => f.endsWith('sample.json')));
  for (const f of files.filter(
    (f) => /\.(html|js|json|css)$/.test(f) && !f.includes(`${path.sep}examples${path.sep}`),
  )) {
    const text = readFileSync(f, 'utf8');
    assert.ok(!text.includes('/api/'), `${f} mentions /api/`);
    assert.ok(!text.includes('AppState'), `${f} has the local app state`);
    assert.ok(!text.includes('OPENROUTER'), `${f} mentions a key`);
  }
});

// ---- npm run preview:public 的伺服器 ----
test('the preview server serves pages like a static host: files, folders, the 404 page with status 404, and a base path', async () => {
  const { createPreview } = await import('../scripts/preview-public.mjs');
  const run = async (base: string, fn: (url: string) => Promise<void>) => {
    const server = createPreview(out, base);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    try {
      await fn(`http://127.0.0.1:${(server.address() as { port: number }).port}`);
    } finally {
      server.close();
    }
  };
  await run('', async (u) => {
    const home = await fetch(u + '/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type') ?? '', /text\/html/);
    assert.equal((await fetch(`${u}/a/${FIXTURE_IDS[0]}/`)).status, 200);
    assert.equal((await fetch(`${u}/a/${FIXTURE_IDS[0]}/explore/`)).status, 200);
    const json = await fetch(`${u}/examples/index.json`);
    assert.match(json.headers.get('content-type') ?? '', /application\/json/);
    assert.equal(Array.isArray(await json.json()), true);
    const missing = await fetch(`${u}/a/00000000-0000-4000-8000-000000000000/`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /<html/);
    assert.equal((await fetch(`${u}/../../etc/passwd`)).status, 404); // 資料夾外面的檔案不給
  });
  await run('/debate', async (u) => {
    assert.equal((await fetch(`${u}/debate/`)).status, 200);
    assert.equal((await fetch(`${u}/debate/examples/index.json`)).status, 200);
  });
});

// ---- 沒有 examples 資料夾（或沒有任何發佈的分析）時也要建得起來，網站只顯示空的清單 ----
test('the build works without an examples folder or without any analysis, and the list is empty', () => {
  const emptyDir = mkdtempSync(path.join(tmpdir(), 'debate-public-empty-'));
  for (const dir of [path.join(emptyDir, 'missing'), emptyDir]) {
    const site = path.join(mkdtempSync(path.join(tmpdir(), 'debate-public-out-')), 'site');
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-public.mjs')], {
      cwd: ROOT,
      env: { ...process.env, EXAMPLES_DIR: dir, PUBLIC_OUT: site },
      stdio: 'pipe',
    });
    assert.ok(existsSync(path.join(site, 'index.html')));
    assert.ok(existsSync(path.join(site, '404.html')));
    assert.equal(readFileSync(path.join(site, 'examples', 'index.json'), 'utf8').trim(), '[]');
    assert.ok(!existsSync(path.join(site, 'a')));
  }
}, 180000);
