import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import express from 'express';
import { devReload, injectScript } from '../lib/devreload.js';

const dir = mkdtempSync(path.join(tmpdir(), 'debate-dev-'));
writeFileSync(path.join(dir, 'index.html'), '<html><body><p>hi</p></body></html>');
const app = express();
const dev = devReload(app, dir, { debounceMs: 20 });
const server = await new Promise((r) => {
  const s = app.listen(0, () => r(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
after(() => {
  dev.close();
  server.close();
});

test('injectScript puts the client script before </body>, or at the end without one', () => {
  assert.match(injectScript('<body>x</body>'), /x<script src="\/__livereload\.js"><\/script><\/body>/);
  assert.match(injectScript('plain'), /^plain<script/);
});

test('the page is served with the live-reload script and the script itself is served', async () => {
  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /<p>hi<\/p><script src="\/__livereload\.js"><\/script><\/body>/);
  const js = await fetch(`${base}/__livereload.js`);
  assert.equal(js.status, 200);
  assert.match(await js.text(), /EventSource\('\/__livereload'\)/);
});

test('changing a file in public/ sends a reload event; a dotfile does not', { timeout: 10000 }, async () => {
  const res = await fetch(`${base}/__livereload`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let got = '';
  const pump = (async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      got += dec.decode(value);
      if (got.includes('data: app.js')) return;
    }
  })();
  await new Promise((r) => setTimeout(r, 200));
  writeFileSync(path.join(dir, '.DS_Store'), 'x');
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(!got.includes('.DS_Store'), 'dotfiles are ignored');
  writeFileSync(path.join(dir, 'app.js'), 'console.log(1)');
  await pump;
  assert.match(got, /event: reload\ndata: app\.js/);
  assert.ok(!got.includes('.DS_Store'));
  await reader.cancel();
});
