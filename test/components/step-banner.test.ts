// 步驟列：五個步驟、每步前面的圓形（打勾／實心／灰色／進行中／失敗）、沒有狀態文字、做完的步驟有重做
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type StepId, stepStates } from '../../src/lib/client/util.ts';
import StepBanner from '../../src/lib/components/StepBanner.svelte';

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
});
const stages = (s: Record<string, string>) => ({ stages: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { status: v }])) });
const done = (...k: string[]) => Object.fromEntries(k.map((x) => [x, 'done']));
const show = (run: ReturnType<typeof stages> | undefined, open: StepId | null, props: Record<string, unknown> = {}) => {
  comp = mount(StepBanner, { target, props: { steps: stepStates(run, open), onPick: () => {}, onRedo: () => {}, ...props } });
  flushSync();
};
const circles = () => [...target.querySelectorAll('.bc')].map((c) => c.getAttribute('data-state'));

test('five steps in order, each with a circle in front', () => {
  show(undefined, 'source');
  expect([...target.querySelectorAll('.blabel')].map((l) => l.textContent)).toEqual(['影片來源', '發言者分段', '切分單位', '逐句分類', '政見摘要']);
  expect(target.querySelectorAll('.bc').length).toBe(5);
});

test('done steps show a check mark, the open step a filled number, the rest a grey number', () => {
  show(stages(done('transcript', 'speakers', 'units', 'analysis')), 'speakers');
  expect(circles()).toEqual(['done', 'open', 'done', 'done', 'todo']);
  expect(target.querySelectorAll('.bc.done svg').length).toBe(3);
  expect(target.querySelector('.bc.open')!.textContent).toBe('2');
  expect(target.querySelector('.bc.todo')!.textContent).toBe('5');
  expect(target.querySelector('[aria-current="step"]')!.getAttribute('data-step')).toBe('speakers');
});

test('summary pending with the analysis done: steps 1 to 4 show a check mark and step 5 its number', () => {
  show(stages(done('transcript', 'speakers', 'units', 'analysis')), null);
  expect(circles()).toEqual(['done', 'done', 'done', 'done', 'todo']);
});

test('the open unit step has the number 3', () => {
  show(stages(done('transcript', 'speakers')), 'units');
  expect(target.querySelector('.bc.open')!.textContent).toBe('3');
});

test('a running step and a failed step have their own marks', () => {
  show(stages({ ...done('transcript', 'speakers', 'units'), analysis: 'running' }), 'analysis');
  expect(circles()).toEqual(['done', 'done', 'done', 'running', 'todo']);
  unmount(comp!);
  show(stages({ ...done('transcript', 'speakers', 'units'), analysis: 'failed' }), null);
  expect(circles()).toEqual(['done', 'done', 'done', 'failed', 'todo']);
  unmount(comp!);
  show(stages({ ...done('transcript', 'speakers'), units: 'running' }), null);
  expect(circles()).toEqual(['done', 'done', 'running', 'todo', 'todo']);
});

test('no state words are shown', () => {
  show(stages({ ...done('transcript', 'speakers'), analysis: 'failed' }), 'analysis');
  expect(target.textContent).not.toMatch(/進行中|尚未開始|還沒做|已完成|失敗|完成 ·|待處理/);
  unmount(comp!);
  show(stages(done('transcript', 'speakers', 'analysis', 'summary')), 'summary');
  expect(target.textContent).not.toMatch(/進行中|尚未開始|還沒做|已完成|失敗|完成 ·|待處理/);
});

test('redo buttons on done steps and none on steps that are not done', () => {
  show(stages(done('transcript', 'speakers', 'units', 'analysis', 'summary')), 'summary');
  expect([...target.querySelectorAll('[data-redo]')].map((b) => b.getAttribute('data-redo'))).toEqual(['source', 'speakers', 'analysis', 'summary']); // 切分單位沒有重做
  unmount(comp!);
  show(stages(done('transcript')), null);
  expect([...target.querySelectorAll('[data-redo]')].map((b) => b.getAttribute('data-redo'))).toEqual(['source']);
});

test('clicks report the step; without handlers the banner is read-only', () => {
  const picked: string[] = [];
  const redone: string[] = [];
  show(stages(done('transcript', 'speakers')), 'speakers', { onPick: (id: string) => picked.push(id), onRedo: (id: string) => redone.push(id) });
  (target.querySelector('[data-step="analysis"]') as HTMLElement).click();
  (target.querySelector('[data-redo="source"]') as HTMLElement).click();
  expect(picked).toEqual(['analysis']);
  expect(redone).toEqual(['source']);
  unmount(comp!);
  show(stages(done('transcript')), 'source', { onPick: undefined, onRedo: undefined });
  expect([...target.querySelectorAll<HTMLButtonElement>('.bbtn')].every((b) => b.disabled)).toBe(true);
  expect(target.querySelectorAll('[data-redo]').length).toBe(0);
});
