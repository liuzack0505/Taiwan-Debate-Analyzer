import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-marks-')), 'data');
const runs = await import('../src/lib/server/runs.ts');

let app: RunningApp;
let base: string;
before(async () => {
  app = await startApp({ OPENROUTER_API_KEY: '' }); // DATA_DIR 從這個測試行程的環境帶過去
  base = app.url;
});
after(() => app?.stop());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = async (method: string, url: string, body?: unknown): Promise<{ status: number; json: any }> => {
  const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const cues = Array.from({ length: 40 }, (_, i) => ({ start: i * 10, end: i * 10 + 10, text: `第${i}句` }));
const cands = [{ id: 'c1', number: null, name: '侯友宜' }, { id: 'c2', number: 2, name: '賴清德' }];
const newRun = async () => {
  const { json } = await call('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = json.run.id;
  await call('PUT', `/api/runs/${id}/transcript`, { cues, title: 't' });
  return id;
};
const get = async (id: string) => (await call('GET', `/api/runs/${id}`)).json;

test('PUT marks derives the turns and speakers, completes the speaker step, and keeps the candidates on the run', async () => {
  const id = await newRun();
  const r = await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 3, speaker: 'c1' }, { cue: 10, speaker: 'mod' }, { cue: 12, speaker: 'skip' }, { cue: 15, speaker: 'c2' }] });
  assert.equal(r.status, 200);
  const g = await get(id);
  assert.equal(g.run.stages.speakers.status, 'done');
  assert.deepEqual(g.run.candidates.map((c: { name: string }) => c.name), ['侯友宜', '賴清德']);
  assert.equal(g.speakers.manual, true);
  assert.deepEqual(g.speakers.segments.map((s: { state: number; speaker: string; from: number; to: number; trimmed: boolean }) => [s.state, s.speaker, s.from, s.to, s.trimmed]), [
    [1, 'host', 0, 2, false], [2, 'candidate_1', 3, 9, false], [3, 'host', 10, 11, false], [4, 'other', 12, 14, true], [5, 'candidate_2', 15, 39, false],
  ]);
  assert.equal(g.speakers.speakers[3], 'c1');
  assert.equal(g.speakers.speakers[13], 'other');
  assert.equal(g.speakers.trimmedSeconds, 30);
});

test('an invalid save is rejected and the saved assignment is unchanged', async () => {
  const id = await newRun();
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 3, speaker: 'c1' }] });
  const before = (await get(id)).speakers;
  for (const bad of [
    { candidates: cands, marks: [{ cue: 99, speaker: 'c1' }] },
    { candidates: cands, marks: [{ cue: 5, speaker: 'c1' }, { cue: 4, speaker: 'c2' }] },
    { candidates: cands, marks: [{ cue: 5, speaker: 'nobody' }] },
    { candidates: [{ id: 'c1', name: '' }], marks: [] },
    { candidates: [{ id: 'mod', name: 'x' }], marks: [] },
    { candidates: [cands[0], cands[0]], marks: [] },
  ]) assert.equal((await call('PUT', `/api/runs/${id}/speakers`, bad)).status, 400, JSON.stringify(bad));
  assert.deepEqual((await get(id)).speakers, before);
});

test('changing the assignment of a run with an analysis discards the analysis', async () => {
  const id = await newRun();
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 3, speaker: 'c1' }] });
  await runs.completeStage(id, 'analysis', { labels: [], complete: true });
  assert.equal((await get(id)).run.stages.analysis.status, 'done');
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 4, speaker: 'c1' }] });
  const g = await get(id);
  assert.equal(g.run.stages.analysis.status, 'pending');
  assert.equal(g.analysis, null);
});

test('a run saved by the earlier automatic split keeps its corrections and meta when the assignment is saved', async () => {
  const id = await newRun();
  const corrections = [{ from: '同友宜', to: '侯友宜', count: 3 }];
  await runs.completeStage(id, 'speakers', {
    model: 'm', tier: 1, candidates: cands, moderator: '李進勇', segments: [{ speaker: 'host', from: 0, to: 39, trimmed: false }], speakers: new Array(40).fill('mod'), corrections, trimmedSeconds: 0, usedMeta: true, meta: { title: 'T', description: 'D' },
  }, { candidates: cands });
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 5, speaker: 'c2' }] });
  const s = (await get(id)).speakers;
  assert.deepEqual(s.corrections, corrections);
  assert.deepEqual(s.meta, { title: 'T', description: 'D' });
  assert.equal(s.moderator, '李進勇');
  assert.equal(s.tier, 1);
});

const DESC = '主持人：李進勇\n0:13 中選會主任委員李進勇委員\n0:44 程序說明\n第一輪\n2:35 侯友宜先生\n3:00 賴清德先生\n5:50 侯友宜先生';
test('suggest keeps the user marks, replaces old suggested ones and drops a suggestion that lands on a user mark', async () => {
  const id = await newRun();
  await runs.completeStage(id, 'speakers', {
    manual: true, tier: 1, candidates: cands, moderator: '李進勇', segments: [], speakers: new Array(40).fill('mod'), corrections: [], trimmedSeconds: 0, usedMeta: true,
    meta: { title: 'T', description: DESC },
    marks: [{ cue: 5, speaker: 'c2', suggested: true }, { cue: 15, speaker: 'c2' }, { cue: 30, speaker: 'skip' }],
  }, { candidates: cands });
  const r = await call('POST', `/api/runs/${id}/speakers/suggest`);
  assert.equal(r.status, 200);
  const marks = (await get(id)).speakers.marks;
  // 2:35 = 155 秒 → cue 15（使用者標的 c2，建議的 c1 被丟掉）；3:00 = 180 → cue 18 賴清德，但前一個標記已經是 c2，沒有意義所以不留；5:50 = 350 → cue 35 侯友宜
  assert.deepEqual(marks, [{ cue: 15, speaker: 'c2' }, { cue: 30, speaker: 'skip' }, { cue: 35, speaker: 'c1', suggested: true }]);
  assert.equal(r.json.suggested, 1);
});

test('POST /api/speakers with a run id completes the speaker step with an all-host assignment and no candidates when there is no key', async () => {
  const id = await newRun();
  const res = await fetch(`${base}/api/speakers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ runId: id, cues: cues.map(({ text, start }) => ({ text, start })) }) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.runId, id);
  assert.match(body.warning, /OPENROUTER_API_KEY/);
  const g = await get(id);
  assert.equal(g.run.stages.speakers.status, 'done');
  assert.equal(g.speakers.manual, true);
  assert.deepEqual(g.speakers.candidates, []);
  assert.deepEqual(g.speakers.marks, []);
  assert.equal(g.speakers.segments.length, 1);
  assert.equal(g.speakers.segments[0].time.end, 400); // 最後一段的結束時間用逐字稿存的 cue 結束時間（40 個 cue × 10 秒）
});

test('saving the same turns again (only the suggested flags changed) keeps a finished analysis', async () => {
  const id = await newRun();
  const marks = [{ cue: 3, speaker: 'c1', suggested: true }, { cue: 10, speaker: 'mod' }];
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks });
  await runs.completeStage(id, 'analysis', { labels: [], complete: true });
  const confirmed = marks.map(({ cue, speaker }) => ({ cue, speaker }));
  assert.equal((await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: confirmed })).status, 200);
  const g = await get(id);
  assert.equal(g.run.stages.analysis.status, 'done');
  assert.deepEqual(g.speakers.marks, confirmed);
});

test('split points of the section list are saved even with no kind, are checked, and changing only them keeps a finished analysis', async () => {
  const id = await newRun();
  const marks = [{ cue: 3, speaker: 'c1' }, { cue: 10, speaker: 'mod' }];
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks });
  await runs.completeStage(id, 'analysis', { labels: [], complete: true });
  assert.equal((await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks, breaks: [7, 5, 7] })).status, 200);
  let g = await get(id);
  assert.deepEqual(g.speakers.breaks, [5, 7]); // 排好、不重複；沒有段落也存著
  assert.equal(g.speakers.sections, undefined);
  assert.equal(g.run.stages.analysis.status, 'done'); // 只改分開點：分析還在
  // 沒送 breaks：保留原本的
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks });
  assert.deepEqual((await get(id)).speakers.breaks, [5, 7]);
  for (const bad of [[0], [40], [1.5], 'x']) assert.equal((await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks, breaks: bad })).status, 400, JSON.stringify(bad));
  // 送空的：拿掉
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks, breaks: [] });
  g = await get(id);
  assert.equal(g.speakers.breaks, undefined);
});
