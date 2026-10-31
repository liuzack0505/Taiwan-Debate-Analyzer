// 四個步驟的狀態：和伺服器記的四個步驟一一對應，首頁卡片和步驟列共用
import { expect, test } from 'vitest';
import { defaultStep, parseStep, STAGE_LABEL, STEP_LABEL, stepStates } from '../src/lib/client/util.ts';

const run = (s: Record<string, string>) => ({ stages: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { status: v }])) });
const done = (...k: string[]) => Object.fromEntries(k.map((x) => [x, 'done']));
const view = (r: ReturnType<typeof run> | undefined, open: Parameters<typeof stepStates>[1] = null) => stepStates(r, open).map((s) => `${s.id}:${s.open ? 'open' : s.done ? 'done' : 'todo'}${s.overlay ? `/${s.overlay}` : ''}`);

test('four steps in order with the new names', () => {
  expect(stepStates(undefined).map((s) => s.label)).toEqual(['影片來源', '發言者分段', '逐句分類', '政見摘要']);
  expect(STEP_LABEL.speakers).toBe('發言者分段');
  expect(STAGE_LABEL.speakers).toBe('發言者分段');
  expect(JSON.stringify([STEP_LABEL, STAGE_LABEL])).not.toContain('誰在說話');
  expect(JSON.stringify(STEP_LABEL)).not.toContain('分析結果'); // 分析結果不是一個步驟
});

test('each step takes the state of the recorded step of the same name', () => {
  expect(view(run(done('transcript', 'speakers', 'analysis')))).toEqual(['source:done', 'speakers:done', 'analysis:done', 'summary:todo']);
  expect(view(run(done('transcript', 'speakers')))).toEqual(['source:done', 'speakers:done', 'analysis:todo', 'summary:todo']);
});

test('the open step is marked open and keeps its own done state out of the way', () => {
  expect(view(run(done('transcript', 'speakers', 'analysis', 'summary')), 'speakers')).toEqual(['source:done', 'speakers:open', 'analysis:done', 'summary:done']);
});

test('a running or failed step has an overlay', () => {
  expect(view(run({ ...done('transcript', 'speakers'), analysis: 'running' }))).toEqual(['source:done', 'speakers:done', 'analysis:todo/running', 'summary:todo']);
  expect(view(run({ ...done('transcript', 'speakers'), analysis: 'failed' }))[2]).toBe('analysis:todo/failed');
  expect(view(run({ ...done('transcript', 'speakers', 'analysis'), summary: 'running' }))[3]).toBe('summary:todo/running');
});

test('redo is offered for done steps only', () => {
  expect(stepStates(run(done('transcript', 'speakers', 'analysis', 'summary'))).map((s) => s.redo)).toEqual([true, true, true, true]);
  expect(stepStates(run(done('transcript'))).map((s) => s.redo)).toEqual([true, false, false, false]);
  expect(stepStates(run({})).some((s) => s.redo)).toBe(false);
});

test('a run without records shows every step as not done', () => {
  expect(view(undefined)).toEqual(['source:todo', 'speakers:todo', 'analysis:todo', 'summary:todo']);
});

test('default step: the first step that is not done, or the last step (the summary) when all are done', () => {
  expect(defaultStep(undefined)).toBe('source');
  expect(defaultStep(run(done('transcript')))).toBe('speakers');
  expect(defaultStep(run({ ...done('transcript', 'speakers'), analysis: 'failed' }))).toBe('analysis');
  expect(defaultStep(run(done('transcript', 'speakers', 'analysis')))).toBe('summary');
  expect(defaultStep(run(done('transcript', 'speakers', 'analysis', 'summary')))).toBe('summary');
});

test('parseStep accepts the four ids and reads the old "results" as the sentence classification step', () => {
  expect(parseStep('speakers')).toBe('speakers');
  expect(parseStep('analysis')).toBe('analysis');
  expect(parseStep('results')).toBe('analysis');
  expect(parseStep('nope')).toBeNull();
  expect(parseStep(null)).toBeNull();
});
