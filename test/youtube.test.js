import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runSources } from '../lib/youtube.js';

const cue = [{ start: 0, end: 1, text: 'hi' }];
const src = (label, fn, captions = true) => ({ label, fn, captions });
const noCaptions = () => Promise.reject(Object.assign(new Error('沒有字幕'), { noCaptions: true }));

test('a definitive "no captions" skips other caption sources and goes to whisper', async () => {
  const called = [];
  const r = await runSources('aaaaaaaaaaa', [
    src('a', async () => { called.push('a'); return noCaptions(); }),
    src('b', async () => { called.push('b'); return { cues: cue }; }),
    src('whisper', async () => { called.push('w'); return { cues: cue, title: 't', via: 'whisper' }; }, false),
  ]);
  assert.deepEqual(called, ['a', 'w']);
  assert.equal(r.via, 'whisper');
});

test('an ordinary failure still falls through to the next caption source', async () => {
  const called = [];
  const r = await runSources('aaaaaaaaaaa', [
    src('a', async () => { called.push('a'); throw new Error('network'); }),
    src('b', async () => { called.push('b'); return { cues: cue, title: 't', via: 'b' }; }),
  ]);
  assert.deepEqual(called, ['a', 'b']);
  assert.equal(r.via, 'b');
});

test('all sources failing reports each error with status 502', async () => {
  await assert.rejects(
    runSources('aaaaaaaaaaa', [src('a', noCaptions), src('w', async () => { throw new Error('boom'); }, false)]),
    (e) => e.status === 502 && /a：沒有字幕/.test(e.message) && /w：boom/.test(e.message)
  );
});

test('whisperNames: given names win, otherwise getNames is used, and any failure just means no hint', async () => {
  const { whisperNames } = await import('../lib/youtube.js');
  assert.deepEqual(await whisperNames({ names: ['侯友宜'], getNames: async () => ['x'] }, 'v'), ['侯友宜']);
  assert.deepEqual(await whisperNames({ getNames: async () => ['侯友宜', ' ', 5, '賴清德'] }, 'v'), ['侯友宜', '賴清德']);
  assert.deepEqual(await whisperNames({ getNames: async () => { throw new Error('no key'); } }, 'v'), []);
  assert.deepEqual(await whisperNames({ getNames: async () => 'oops' }, 'v'), []);
  assert.deepEqual(await whisperNames({}, 'v'), []);
});

test('viaWhisper passes the discovered names to Whisper and still transcribes when discovery fails', async () => {
  const { viaWhisper } = await import('../lib/youtube.js');
  const seen = [];
  const deps = { fetchTitle: async () => '政見發表會', transcribeVideo: async (id, o) => (seen.push(o), { cues: [{ start: 0, end: 1, text: 'hi' }], via: 'whisper' }) };
  const progress = [];
  const r = await viaWhisper('aaaaaaaaaaa', { getNames: async () => ['侯友宜', '李進勇'], onProgress: (p) => progress.push(p.stage) }, deps);
  assert.deepEqual(seen[0].names, ['侯友宜', '李進勇']);
  assert.equal(seen[0].title, '政見發表會');
  assert.deepEqual(progress, ['nocaptions', 'names']);
  assert.equal(r.via, 'whisper');

  seen.length = 0;
  const r2 = await viaWhisper('aaaaaaaaaaa', { getNames: async () => { throw new Error('boom'); } }, deps);
  assert.deepEqual(seen[0].names, []); // 沒提示，照樣轉錄
  assert.equal(r2.via, 'whisper');
});
