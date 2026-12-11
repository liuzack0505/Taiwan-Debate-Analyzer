// 五個步驟的狀態：和伺服器記的五個步驟一一對應，首頁卡片和步驟列共用
import { expect, test } from 'vitest';
import { defaultStep, parseStep, redoWarning, STAGE_LABEL, STEP_LABEL, stepStates } from '#lib/web/util.ts';

const run = (s: Record<string, string>) => ({
  stages: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { status: v }])),
});
const done = (...k: string[]) => Object.fromEntries(k.map((x) => [x, 'done']));
const view = (r: ReturnType<typeof run> | undefined, open: Parameters<typeof stepStates>[1] = null) =>
  stepStates(r, open).map(
    (s) => `${s.id}:${s.open ? 'open' : s.done ? 'done' : 'todo'}${s.overlay ? `/${s.overlay}` : ''}`,
  );

test('five steps in order with the new names', () => {
  expect(stepStates(undefined).map((s) => s.label)).toEqual([
    '影片來源',
    '講者與段落',
    '切分單位',
    '逐句分類',
    '政見摘要',
  ]);
  expect(STEP_LABEL.speakers).toBe('講者與段落');
  expect(STAGE_LABEL.speakers).toBe('講者與段落');
  expect(STEP_LABEL.units).toBe('切分單位');
  expect(STAGE_LABEL.units).toBe('切分單位');
  expect(JSON.stringify([STEP_LABEL, STAGE_LABEL])).not.toContain('誰在說話');
  expect(JSON.stringify(STEP_LABEL)).not.toContain('分析結果'); // 分析結果不是一個步驟
});

test('each step takes the state of the recorded step of the same name', () => {
  expect(view(run(done('transcript', 'speakers', 'units', 'analysis')))).toEqual([
    'source:done',
    'speakers:done',
    'units:done',
    'analysis:done',
    'summary:todo',
  ]);
  expect(view(run(done('transcript', 'speakers')))).toEqual([
    'source:done',
    'speakers:done',
    'units:todo',
    'analysis:todo',
    'summary:todo',
  ]);
});

test('the open step is marked open and keeps its own done state out of the way', () => {
  expect(view(run(done('transcript', 'speakers', 'units', 'analysis', 'summary')), 'speakers')).toEqual([
    'source:done',
    'speakers:open',
    'units:done',
    'analysis:done',
    'summary:done',
  ]);
});

test('a running or failed step has an overlay', () => {
  expect(view(run({ ...done('transcript', 'speakers'), units: 'running' }))[2]).toBe('units:todo/running');
  expect(view(run({ ...done('transcript', 'speakers', 'units'), analysis: 'running' }))).toEqual([
    'source:done',
    'speakers:done',
    'units:done',
    'analysis:todo/running',
    'summary:todo',
  ]);
  expect(view(run({ ...done('transcript', 'speakers', 'units'), analysis: 'failed' }))[3]).toBe('analysis:todo/failed');
  expect(view(run({ ...done('transcript', 'speakers', 'units', 'analysis'), summary: 'running' }))[4]).toBe(
    'summary:todo/running',
  );
});

test('the step states have no redo flag: redo is in each step card, not in the banner', () => {
  expect(stepStates(run(done('transcript', 'speakers', 'units', 'analysis', 'summary'))).some((s) => 'redo' in s)).toBe(
    false,
  );
});

test('redo of the video source always asks; redo of 講者與段落 asks only when a later step is done', () => {
  expect(redoWarning('source', run(done('transcript')))).toContain('音訊會再送一次');
  expect(redoWarning('speakers', run(done('transcript', 'speakers')))).toBeNull();
});

test('redoing a step names the later done steps that are discarded, the unit step among them', () => {
  expect(redoWarning('speakers', run(done('transcript', 'speakers', 'units')))).toContain('切分單位');
  expect(redoWarning('units', run(done('transcript', 'speakers', 'units', 'analysis')))).toContain('逐句分類');
});

test('a run without records shows every step as not done', () => {
  expect(view(undefined)).toEqual(['source:todo', 'speakers:todo', 'units:todo', 'analysis:todo', 'summary:todo']);
});

test('default step: the first step that is not done, or the last step (the summary) when all are done', () => {
  expect(defaultStep(undefined)).toBe('source');
  expect(defaultStep(run(done('transcript')))).toBe('speakers');
  expect(defaultStep(run(done('transcript', 'speakers')))).toBe('units');
  expect(defaultStep(run({ ...done('transcript', 'speakers', 'units'), analysis: 'failed' }))).toBe('analysis');
  expect(defaultStep(run(done('transcript', 'speakers', 'units', 'analysis')))).toBe('summary');
  expect(defaultStep(run(done('transcript', 'speakers', 'units', 'analysis', 'summary')))).toBe('summary');
});

test('parseStep accepts the five ids and reads the old "results" as the sentence classification step', () => {
  expect(parseStep('speakers')).toBe('speakers');
  expect(parseStep('units')).toBe('units');
  expect(parseStep('analysis')).toBe('analysis');
  expect(parseStep('results')).toBe('analysis');
  expect(parseStep('nope')).toBeNull();
  expect(parseStep(null)).toBeNull();
});
