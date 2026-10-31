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

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)]));

before(() => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-public.mjs')], { cwd: ROOT, env: { ...process.env, EXAMPLES_DIR: examples, PUBLIC_OUT: out }, stdio: 'pipe' });
}, 180000);

test('the output has the home page, a page for each published analysis, the 404 fallback and a copy of the examples', () => {
  assert.ok(existsSync(path.join(out, 'index.html')));
  for (const id of FIXTURE_IDS) {
    assert.ok(existsSync(path.join(out, 'a', id, 'index.html')), `page of ${id}`);
    assert.ok(existsSync(path.join(out, 'examples', `${id}.json`)));
  }
  assert.ok(existsSync(path.join(out, 'examples', 'index.json')));
  assert.ok(existsSync(path.join(out, '404.html')));
  assert.equal(readFileSync(path.join(out, 'examples', 'index.json'), 'utf8'), readFileSync(path.join(examples, 'index.json'), 'utf8'));
});

test('the pages are prerendered with their data', () => {
  assert.match(readFileSync(path.join(out, 'index.html'), 'utf8'), /政見發表會逐句分析/);
  assert.match(readFileSync(path.join(out, 'a', FIXTURE_IDS[0], 'index.html'), 'utf8'), /新港市長候選人電視政見發表會/);
});

test('nothing of the local app is in the build: no API address, no server code, no sample data', () => {
  const files = walk(out);
  assert.ok(!files.some((f) => f.endsWith('sample.json')));
  for (const f of files.filter((f) => /\.(html|js|json|css)$/.test(f) && !f.includes(`${path.sep}examples${path.sep}`))) {
    const text = readFileSync(f, 'utf8');
    assert.ok(!text.includes('/api/'), `${f} mentions /api/`);
    assert.ok(!text.includes('AppState'), `${f} has the local app state`);
    assert.ok(!text.includes('OPENROUTER'), `${f} mentions a key`);
  }
});
