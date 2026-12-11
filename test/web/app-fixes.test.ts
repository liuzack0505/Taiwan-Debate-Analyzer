// AppState 的幾個錯誤（重構研究找到的）：探索頁不放略過的內容、換了一筆之後上一筆的講者建議不改畫面、
// 分析做完時政見摘要跟著伺服器（伺服器作廢了就不再顯示）
import { flushSync } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { analysisFile } from '../helpers/saved-run.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
type Reply = unknown | Promise<unknown>;
const replies: Record<string, Reply> = {};
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string, init?: { method?: string }) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const body = await (key in replies
      ? replies[key]
      : url.endsWith('/progress')
        ? { running: false }
        : url === '/api/runs'
          ? { runs: [] }
          : {});
    return { ok: true, status: 200, json: async () => body };
  }),
);
const { AppState } = await import('#lib/web/app.svelte.ts');

const cues = Array.from({ length: 8 }, (_, i) => ({ start: i * 5, end: i * 5 + 5, text: `第${i}句。` }));
const candidates = [{ id: 'c1', number: 1, name: '甲' }];
const stages = (over: Record<string, string> = {}) =>
  Object.fromEntries(
    Object.entries({
      transcript: 'done',
      speakers: 'done',
      units: 'done',
      analysis: 'done',
      summary: 'pending',
      ...over,
    }).map(([k, v]) => [k, { status: v }]),
  );
// cue 0–1 是略過的內容（主持人開場前），2–3 主持人，4–7 候選人
const speakers = {
  candidates,
  marks: [
    { cue: 2, speaker: 'mod' },
    { cue: 4, speaker: 'c1' },
  ],
  speakers: cues.map((_, i) => (i < 4 ? 'mod' : 'c1')),
  segments: [{ speaker: 'mod', from: 0, to: 1, trimmed: true, reason: 'pre-show' }],
};
const analysis = analysisFile({ labels: [['s2', { function: 'policy' } as never]], groups: [0, 2, 4, 6] });
const fullRun = (id: string, over: Record<string, unknown> = {}) => ({
  run: { id, version: 1, source: { kind: 'youtube', videoId: 'v' }, candidates, stages: stages() },
  transcript: { cues },
  speakers,
  units: null,
  analysis,
  summary: null,
  ...over,
});

let app: InstanceType<typeof AppState>;
afterEach(() => {
  for (const j of Object.values(app.jobs)) j.stop();
  for (const k of Object.keys(replies)) delete replies[k];
});

test('the explore page gets no skipped units, so skipped content is never shown as the moderator', async () => {
  app = new AppState();
  await app.openRun('r1', fullRun('r1') as never, { view: 'explore' });
  expect(app.results.sentences.map((s) => [s.id, s.speaker])).toEqual([
    ['s0', 'trimmed'],
    ['s1', 'mod'],
    ['s2', 'c1'],
  ]); // 分析用的單位照舊（編號是位置）
  expect(app.analysis.units.map((s) => [s.id, s.speaker])).toEqual([
    ['s1', 'mod'],
    ['s2', 'c1'],
  ]);
});

test('a speaker suggestion still running for run A changes nothing after run B is opened', async () => {
  app = new AppState();
  await app.openRun(
    'r1',
    fullRun('r1', {
      analysis: null,
      run: {
        id: 'r1',
        version: 1,
        source: { kind: 'youtube', videoId: 'v' },
        candidates,
        stages: stages({ analysis: 'pending' }),
      },
    }) as never,
  );
  flushSync();
  let answer!: (v: unknown) => void;
  replies['POST /api/runs/r1/speakers/suggest'] = new Promise((r) => (answer = r));
  app.askRedo('speakers');
  if (app.redoAsk) app.confirmRedo();
  await vi.waitFor(() => expect(app.assignment.suggesting).toBe(true));

  const other = { ...speakers, marks: [{ cue: 6, speaker: 'c1' }] };
  await app.openRun('r2', fullRun('r2', { speakers: other, analysis: null }) as never);
  expect([app.assignment.suggesting, app.busy]).toEqual([false, null]); // 換了一筆：不再顯示「講者與段落」進行中

  answer({
    speakers: { marks: [{ cue: 1, speaker: 'c1' }], sections: null },
    suggested: 1,
    run: { stages: stages({ analysis: 'pending' }) },
  });
  await new Promise((r) => setTimeout(r, 0));
  expect([app.runId, app.assignment.turnMarks, app.assignment.suggesting, app.assignment.saveStatus]).toEqual([
    'r2',
    other.marks,
    false,
    '',
  ]);
});

test('when the analysis finishes, the summary follows the server: a summary the server reset is no longer shown', async () => {
  app = new AppState();
  const summary = { model: 'm', at: 'x', candidates: [{ id: 'c1', inputIds: ['s2'], directions: [] }] };
  await app.openRun(
    'r1',
    fullRun('r1', {
      summary,
      run: {
        id: 'r1',
        version: 1,
        source: { kind: 'youtube', videoId: 'v' },
        candidates,
        stages: stages({ summary: 'done' }),
      },
    }) as never,
  );
  expect(app.results.summary).toEqual(summary);
  replies['POST /api/runs/r1/analysis'] = { run: {} };
  replies['GET /api/runs/r1'] = fullRun('r1', { summary: null });
  await app.jobs.analysis.start({ mode: 'exchanges' });
  await vi.waitFor(() => expect(app.jobs.analysis.running).toBe(false));
  expect(app.results.summary).toBe(null);
});

test('a run read while its transcription is still saving (the transcript file is there, the step still runs) keeps watching it', async () => {
  app = new AppState();
  replies['GET /api/runs/r1/progress'] = { running: true, stage: 'transcript', progress: null };
  await app.openRun(
    'r1',
    fullRun('r1', {
      speakers: null,
      analysis: null,
      run: {
        id: 'r1',
        version: 1,
        source: { kind: 'youtube', videoId: 'v' },
        candidates,
        stages: stages({ transcript: 'running', speakers: 'pending', units: 'pending', analysis: 'pending' }),
      },
    }) as never,
  );
  flushSync();
  expect(app.jobs.transcript.running).toBe(true); // 還在輪詢：做完時才會接著打開這筆
});

test('e: a run without a transcript opened after a run with marks shows none of the earlier speaker state', async () => {
  app = new AppState();
  await app.openRun(
    'r1',
    fullRun('r1', { speakers: { ...speakers, sections: [{ from: 4, to: 7, kind: 'cross' }] } }) as never,
  );
  expect(app.assignment.turnMarks.length).toBe(2);
  await app.openRun(
    'r2',
    fullRun('r2', {
      transcript: null,
      speakers: null,
      analysis: null,
      run: {
        id: 'r2',
        version: 1,
        source: { kind: 'youtube', videoId: 'v2' },
        candidates: [],
        stages: stages({ transcript: 'pending', speakers: 'pending', units: 'pending', analysis: 'pending' }),
      },
    }) as never,
  );
  expect([
    app.assignment.turnMarks,
    app.assignment.segments,
    app.assignment.sections,
    app.assignment.fixedSpeakers,
    app.assignment.warning,
    app.assignment.split.state,
    app.source,
  ]).toEqual([[], [], null, null, null, 'idle', null]);
});
