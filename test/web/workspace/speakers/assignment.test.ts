// 講者與段落的狀態：讀進一筆（有講者、沒有講者、沒有逐字稿、範例）、換人點換算成講者、
// 有分析時改講者要先確認（只改段落種類不用）、有別的步驟在跑就不改、改了 0.6 秒後存
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Assignment, type AssignmentHost } from '#lib/web/workspace/speakers/states/assignment.svelte.ts';
import { savedRunOf, speakersFile } from '../../../helpers/saved-run.ts';

const cues = Array.from({ length: 6 }, (_, i) => ({ start: i * 5, end: i * 5 + 5, text: `第${i}句。` }));
const candidates = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
];
const speakers = speakersFile({
  candidates,
  speakers: ['mod', 'mod', 'c1', 'c1', 'c2', 'c2'],
  marks: [
    { cue: 2, speaker: 'c1' },
    { cue: 4, speaker: 'c2' },
  ],
  sections: [{ from: 2, to: 3, kind: 'cross' }],
});

let calls: string[];
let busy: string | null;
let analysed: boolean;
let a: Assignment;
beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  busy = null;
  analysed = false;
  const host: AssignmentHost = {
    api: async (method, url) => void calls.push(`${method} ${url}`),
    runId: () => 'r1',
    generation: () => 1,
    busyExcept: () => busy,
    hasAnalysis: () => analysed,
    applyRun: (run) => void calls.push(`run ${JSON.stringify(run.stages)}`),
    clearResults: () => void calls.push('clear results'),
    localStage: (s, st) => void calls.push(`stage ${s} ${st}`),
    loadRuns: () => void calls.push('loadRuns'),
    videoId: () => 'v',
  };
  a = new Assignment(host);
});
afterEach(() => vi.useRealTimers());

test('load restores the speakers of a saved run; without speakers everyone is the moderator; without a transcript all is cleared', () => {
  a.load(savedRunOf({ transcript: { cues }, speakers }));
  expect([a.turnMarks.length, a.sections, a.split.state, a.canEdit, a.labelAt(3), a.labelAt(5)]).toEqual([
    2,
    [{ from: 2, to: 3, kind: 'cross' }],
    'ok',
    true,
    'c1',
    'c2',
  ]);
  a.load(savedRunOf({ transcript: { cues } }));
  expect([a.speakers, a.turnMarks, a.split.state, a.canEdit]).toEqual([cues.map(() => 'mod'), [], 'idle', false]);
  a.load(savedRunOf({ transcript: { cues }, speakers }));
  const g = savedRunOf({});
  g.run.candidates = [{ id: 'c1', number: 1, name: '甲' }];
  a.load(g);
  expect([a.rawCues, a.turnMarks, a.segments, a.sections, a.fixedSpeakers, a.candidates.map((c) => c.id)]).toEqual([
    [],
    [],
    [],
    null,
    null,
    ['c1'],
  ]);
});

test('the sample keeps its own speakers and cannot be edited', () => {
  const g = savedRunOf({ transcript: { cues }, speakers });
  g.run.source = { kind: 'sample', title: '範例' } as never;
  a.load(g);
  expect([a.fixedSpeakers, a.turnMarks, a.canEdit]).toEqual([speakers.speakers, [], false]);
});

test('a mark change with an analysis asks first, then clears the results and saves after 0.6 s; a kind change does not ask', async () => {
  a.load(savedRunOf({ transcript: { cues }, speakers }));
  analysed = true;
  a.setMark(5, 'c1');
  expect(a.editConfirm).toBe(true);
  expect(a.labelAt(5)).toBe('c2');
  a.confirmEdit();
  expect(a.labelAt(5)).toBe('c1');
  expect(calls).toEqual(['clear results']);
  await vi.advanceTimersByTimeAsync(600);
  expect(calls).toEqual(['clear results', 'PUT /api/runs/r1/speakers', 'loadRuns']);
  expect(a.saveStatus).toBe('已儲存');
  a.setSections([]);
  expect(a.editConfirm).toBe(false);
  a.removeMark(4);
  a.cancelEdit();
  expect(a.turnMarks.map((m) => m.cue)).toEqual([2, 4, 5]); // 取消了：4 的換人點還在
});

test('no edit while another step runs: the status says which', () => {
  a.load(savedRunOf({ transcript: { cues }, speakers }));
  busy = '切分單位';
  a.setMark(1, 'c2');
  expect([a.saveStatus, a.saveError, a.turnMarks.length]).toEqual(['「切分單位」進行中，請先取消', true, 2]);
});

test('deleting a candidate gives their marks to the moderator; a new candidate gets the next id and number', () => {
  a.load(savedRunOf({ transcript: { cues }, speakers }));
  a.saveCandidate(null, '丙', null);
  expect(a.candidates.at(-1)).toEqual({ id: 'c3', number: 3, name: '丙' });
  a.deleteCandidate('c2');
  expect(a.turnMarks).toEqual([
    { cue: 2, speaker: 'c1' },
    { cue: 4, speaker: 'mod' },
  ]);
});

test('analysisSpeakers marks the skipped cues as trimmed', () => {
  a.load(savedRunOf({ transcript: { cues }, speakers }));
  a.cues = a.cues.map((c, i) => (i === 0 ? { ...c, trimmed: true } : c));
  expect(a.analysisSpeakers()[0]).toBe('trimmed');
});
