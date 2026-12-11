import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { startApp, type RunningApp } from './helpers/app.ts';
import { analysisFile, speakersFile } from './helpers/saved-run.ts';

process.env.DATA_DIR = path.join(mkdtempSync(path.join(tmpdir(), 'debate-marks-')), 'data');
const runs = await import('#lib/server/runs.ts');

let app: RunningApp;
let base: string;
before(async () => {
  app = await startApp({ OPENROUTER_API_KEY: '' }); // DATA_DIR 從這個測試行程的環境帶過去
  base = app.url;
});
after(() => app?.stop());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = async (method: string, url: string, body?: unknown): Promise<{ status: number; json: any }> => {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const cues = Array.from({ length: 40 }, (_, i) => ({ start: i * 10, end: i * 10 + 10, text: `第${i}句` }));
const cands = [
  { id: 'c1', number: null, name: '侯友宜' },
  { id: 'c2', number: 2, name: '賴清德' },
];
const newRun = async () => {
  const { json } = await call('POST', '/api/runs', { source: { kind: 'paste' } });
  const id = json.run.id;
  await call('PUT', `/api/runs/${id}/transcript`, { cues, title: 't' });
  return id;
};
const get = async (id: string) => (await call('GET', `/api/runs/${id}`)).json;

test('PUT marks derives the turns and speakers, completes the speaker step, and keeps the candidates on the run', async () => {
  const id = await newRun();
  const r = await call('PUT', `/api/runs/${id}/speakers`, {
    candidates: cands,
    marks: [
      { cue: 3, speaker: 'c1' },
      { cue: 10, speaker: 'mod' },
      { cue: 12, speaker: 'skip' },
      { cue: 15, speaker: 'c2' },
    ],
  });
  assert.equal(r.status, 200);
  const g = await get(id);
  assert.equal(g.run.stages.speakers.status, 'done');
  assert.deepEqual(
    g.run.candidates.map((c: { name: string }) => c.name),
    ['侯友宜', '賴清德'],
  );
  assert.equal(g.speakers.manual, true);
  assert.deepEqual(
    g.speakers.segments.map((s: { state: number; speaker: string; from: number; to: number; trimmed: boolean }) => [
      s.state,
      s.speaker,
      s.from,
      s.to,
      s.trimmed,
    ]),
    [
      [1, 'host', 0, 2, false],
      [2, 'candidate_1', 3, 9, false],
      [3, 'host', 10, 11, false],
      [4, 'other', 12, 14, true],
      [5, 'candidate_2', 15, 39, false],
    ],
  );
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
    {
      candidates: cands,
      marks: [
        { cue: 5, speaker: 'c1' },
        { cue: 4, speaker: 'c2' },
      ],
    },
    { candidates: cands, marks: [{ cue: 5, speaker: 'nobody' }] },
    { candidates: [{ id: 'c1', name: '' }], marks: [] },
    { candidates: [{ id: 'mod', name: 'x' }], marks: [] },
    { candidates: [cands[0], cands[0]], marks: [] },
    { candidates: cands, marks: [{ cue: 5, speaker: 'other', unknown: true }] }, // unknown 要和 suggested 一起
    { candidates: cands, marks: [{ cue: 5, speaker: 'other', suggested: true, unknown: false }] },
  ])
    assert.equal((await call('PUT', `/api/runs/${id}/speakers`, bad)).status, 400, JSON.stringify(bad));
  assert.deepEqual((await get(id)).speakers, before);
});

test('changing the assignment of a run with an analysis discards the analysis', async () => {
  const id = await newRun();
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 3, speaker: 'c1' }] });
  await runs.completeStage(id, 'analysis', analysisFile());
  assert.equal((await get(id)).run.stages.analysis.status, 'done');
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 4, speaker: 'c1' }] });
  const g = await get(id);
  assert.equal(g.run.stages.analysis.status, 'pending');
  assert.equal(g.analysis, null);
});

test('a run saved by the earlier automatic split keeps its meta when the assignment is saved', async () => {
  const id = await newRun();
  await runs.completeStage(
    id,
    'speakers',
    speakersFile({
      model: 'm',
      tier: 1,
      candidates: cands,
      moderator: '李進勇',
      speakers: new Array(40).fill('mod'),
      usedMeta: true,
      meta: { title: 'T', description: 'D' },
    }),
    { candidates: cands },
  );
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: [{ cue: 5, speaker: 'c2' }] });
  const s = (await get(id)).speakers;
  assert.deepEqual(s.meta, { title: 'T', description: 'D' });
  assert.equal(s.moderator, '李進勇');
  assert.equal(s.tier, 1);
});

test('suggest with no key: every voice turn is a turn point to choose; user marks stay, old suggestions are replaced, one on a user mark is dropped', async () => {
  const id = await newRun();
  const voices = [
    { piece: 0, voice: 0, start: 0, end: 99, text: '請賴清德先生回答，時間兩分鐘，請開始。' },
    { piece: 0, voice: 1, start: 101, end: 149, text: '我覺得這個問題很重要，第一是交通。' },
    { piece: 0, voice: 2, start: 150, end: 200, text: '我要補充一點，關於住宅的部分。' }, // 落在使用者標的 cue 15
  ];
  await runs.completeStage(id, 'transcript', { cues, title: 't', voices });
  await runs.completeStage(
    id,
    'speakers',
    {
      manual: true,
      tier: 1,
      candidates: cands,
      moderator: '李進勇',
      segments: [],
      speakers: new Array(40).fill('mod'),
      trimmedSeconds: 0,
      usedMeta: false,
      meta: null,
      marks: [
        { cue: 5, speaker: 'c2', suggested: true },
        { cue: 15, speaker: 'c2' },
        { cue: 30, speaker: 'skip' },
      ],
    },
    { candidates: cands },
  );
  const r = await call('POST', `/api/runs/${id}/speakers/suggest`);
  assert.equal(r.status, 200);
  assert.deepEqual((await get(id)).speakers.marks, [
    { cue: 0, speaker: 'other', suggested: true, unknown: true },
    { cue: 10, speaker: 'other', suggested: true, unknown: true },
    { cue: 15, speaker: 'c2' },
    { cue: 30, speaker: 'skip' },
  ]);
  assert.equal(r.json.suggested, 2);
});

test('POST /api/speakers with a run id completes the speaker step with an all-host assignment and no candidates when there is no key', async () => {
  const id = await newRun();
  const res = await fetch(`${base}/api/speakers`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ runId: id, cues: cues.map(({ text, start }) => ({ text, start })) }),
  });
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
  const marks = [
    { cue: 3, speaker: 'c1', suggested: true },
    { cue: 10, speaker: 'mod' },
  ];
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks });
  await runs.completeStage(id, 'analysis', analysisFile());
  const confirmed = marks.map(({ cue, speaker }) => ({ cue, speaker }));
  assert.equal((await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks: confirmed })).status, 200);
  const g = await get(id);
  assert.equal(g.run.stages.analysis.status, 'done');
  assert.deepEqual(g.speakers.marks, confirmed);
});

test('after a speaker change only the changed turns lose their units; the unit step is done again only when every turn has units', async () => {
  const id = await newRun();
  const marks = [
    { cue: 3, speaker: 'c1' },
    { cue: 10, speaker: 'mod' },
    { cue: 20, speaker: 'c2' },
  ];
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks });
  // 輪次：主持人 0–2、c1 3–9、主持人 10–19、c2 20–39，每一輪都切好了
  const unit = (speaker: string, from: number, to: number) => ({ speaker, from, to, starts: [from], fallback: false });
  await runs.completeStage(id, 'units', {
    model: 'm',
    turns: [unit('mod', 0, 2), unit('c1', 3, 9), unit('mod', 10, 19), unit('c2', 20, 39)],
  });
  await runs.completeStage(id, 'analysis', analysisFile());
  // 把 c2 的換人點移到 25：主持人 10–24 和 c2 25–39 這兩輪變了
  await call('PUT', `/api/runs/${id}/speakers`, {
    candidates: cands,
    marks: [marks[0], marks[1], { cue: 25, speaker: 'c2' }],
  });
  let g = await get(id);
  assert.equal(g.run.stages.units.status, 'pending');
  assert.equal(g.run.stages.analysis.status, 'pending');
  assert.equal(g.analysis, null);
  const { currentPlan } = await import('#lib/server/units-job.ts');
  assert.deepEqual(currentPlan({ transcript: g.transcript, speakers: g.speakers }, g.units).have.map(Boolean), [
    true,
    true,
    false,
    false,
  ]);
  // 又存一次一樣的輪次：什麼都不變
  await call('PUT', `/api/runs/${id}/speakers`, {
    candidates: cands,
    marks: [marks[0], marks[1], { cue: 25, speaker: 'c2' }],
  });
  assert.equal((await get(id)).run.stages.units.status, 'pending');
  // 只改候選人的名字：輪次都一樣，每一輪都還有單位，這一步又算做完（分析一樣要重做）
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: cands, marks });
  await runs.completeStage(id, 'units', {
    model: 'm',
    turns: [unit('mod', 0, 2), unit('c1', 3, 9), unit('mod', 10, 19), unit('c2', 20, 39)],
  });
  await runs.completeStage(id, 'analysis', analysisFile());
  await call('PUT', `/api/runs/${id}/speakers`, { candidates: [cands[0], { ...cands[1], name: '賴清德先生' }], marks });
  g = await get(id);
  assert.equal(g.run.stages.units.status, 'done');
  assert.equal(g.run.stages.analysis.status, 'pending');
});
