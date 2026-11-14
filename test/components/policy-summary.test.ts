// 政見摘要元件：只依傳進來的資料畫，按鈕和時間按鈕只回報（不呼叫 API）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AppState } from '../../src/lib/client/app.svelte.ts';
import { labeled } from '../../src/lib/client/util.ts';
import PolicySummary from '../../src/lib/components/PolicySummary.svelte';
import type { Candidate, Sentence, SummaryFile } from '../../src/lib/shared/types.ts';

const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '甲' }, { id: 'c2', number: 2, name: '乙' }, { id: 'c3', number: 3, name: '丙' }];
const cands = labeled(candidates);
const sentences: Sentence[] = ['先蓋捷運', '增加托育中心', '補助租屋', '降低房價'].map((text, i) => ({ id: `s${i}`, idx: i, speaker: 'c1', start: 65 * (i + 1), end: 65 * (i + 1) + 5, text, cue: i }));
const summary: SummaryFile = {
  model: 'm',
  at: 't',
  candidates: [
    {
      id: 'c1',
      inputIds: ['s0', 's1', 's2', 's3'],
      directions: [
        { title: '交通', ideas: [{ text: '興建捷運綠線', sentenceIds: ['s0'] }] },
        { title: '居住', ideas: [{ text: '補助租屋', sentenceIds: ['s2'] }, { text: '降低房價', sentenceIds: ['s3', 's9'] }] },
      ],
    },
    { id: 'c2', inputIds: [], directions: [], error: '模型的輸出無法使用' },
    { id: 'c3', inputIds: [], directions: [] },
  ],
};

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
  vi.unstubAllGlobals();
});
const show = (props: Record<string, unknown>) => {
  comp = mount(PolicySummary, { target, props: { summary: null, cands, sentences, ...props } });
  flushSync();
};
const q = (s: string) => target.querySelector<HTMLElement>(s);
const qa = (s: string) => [...target.querySelectorAll<HTMLElement>(s)];

test('before any summary: a start button that is disabled until the analysis is complete', () => {
  show({ canStart: false });
  expect(q('#start-summary')!.textContent).toBe('產生政見摘要');
  expect((q('#start-summary') as HTMLButtonElement).disabled).toBe(true);
  expect(qa('.summary-cand')).toHaveLength(0);
});

test('pressing the start button reports the mode', () => {
  const onStart = vi.fn();
  show({ canStart: true, onStart });
  q('#start-summary')!.click();
  expect(onStart).toHaveBeenCalledWith('restart');
});

test('directions, ideas and one timestamp for each idea that seeks; no cited-sentence toggle', () => {
  const onSeek = vi.fn();
  show({ summary, canStart: true, onSeek });
  const c1 = q('[data-cand="c1"]')!;
  expect([...c1.querySelectorAll('.direction h4')].map((h) => h.textContent)).toEqual(['交通', '居住']);
  expect([...c1.querySelectorAll('.idea-text')].map((x) => x.textContent)).toEqual(['興建捷運綠線', '補助租屋', '降低房價']);
  const stamps = [...c1.querySelectorAll<HTMLElement>('.ts')];
  expect(stamps.map((b) => b.textContent)).toEqual(['1:05', '3:15', '4:20']); // 每項主張一個時間：依據的句子裡最早的一句（s9 不在句子裡，不算）
  stamps[1].click();
  expect(onSeek).toHaveBeenCalledWith(195);
  expect(c1.querySelectorAll('[data-cite], [data-toggle]')).toHaveLength(0);
  expect(q('#start-summary')!.textContent).toBe('重新產生政見摘要');
});

test('a failed candidate shows its reason while the others render, and a candidate without sentences says so', () => {
  show({ summary, canStart: true });
  expect(q('[data-cand="c2"] [data-cand-error]')!.textContent).toContain('模型的輸出無法使用');
  expect(q('[data-cand="c3"]')!.textContent).toContain('沒有政見句子');
  expect(qa('[data-cand="c1"] .idea')).toHaveLength(3);
});

test('after a failure the retry and restart buttons are offered', () => {
  const onStart = vi.fn();
  show({ summary, failed: true, canStart: true, onStart, error: '1 位候選人沒有做成' });
  expect(q('#start-summary')).toBeNull();
  q('#retry-summary')!.click();
  q('#restart-summary')!.click();
  expect(onStart.mock.calls).toEqual([['continue'], ['restart']]);
  expect(q('#summary-error')!.textContent).toContain('沒有做成');
});

test('while it runs: progress and a cancel button, and no start button', () => {
  const onCancel = vi.fn();
  show({ summary: null, running: true, progress: { done: 1, total: 3 }, onCancel });
  expect(q('#summary-progress')!.textContent).toContain('第 2 / 3 位候選人');
  expect(q('#start-summary')).toBeNull();
  q('#cancel-summary')!.click();
  expect(onCancel).toHaveBeenCalled();
});

test('an out-of-date candidate is marked; the others are not; the top button makes the summary again', () => {
  const onStart = vi.fn();
  show({ summary, stale: ['c1'], canStart: true, onStart });
  expect(q('#summary-stale')).toBeNull(); // 設計稿沒有過時的提示列：只有候選人卡片上的標記
  expect(q('[data-cand="c1"] [data-stale]')!.textContent).toBe('可能已過時');
  expect(q('[data-cand="c3"] [data-stale]')).toBeNull();
  expect(q('[data-cand="c3"] .chip-s')!.textContent).toBe('已產生');
  q('#start-summary')!.click();
  expect(onStart).toHaveBeenCalledWith('restart');
  expect(q('.idea-text')!.textContent).toBe('興建捷運綠線'); // 舊的摘要還在
});

test('read-only: no buttons that start or cancel, but the summary and its timestamps still work', () => {
  const onSeek = vi.fn();
  show({ summary, editable: false, onSeek });
  expect(q('#start-summary')).toBeNull();
  expect(q('#summary-actions')).toBeNull();
  q('.ts')!.click();
  expect(onSeek).toHaveBeenCalled();
});

test('a finished run offers the summary as its next step, and a failed summary resumes from there', () => {
  const app = new AppState();
  const done = { status: 'done' };
  expect(app.nextStage({ id: 'x', stages: { transcript: done, speakers: done, units: done, analysis: done, summary: { status: 'pending' } } })).toBe('summary');
  expect(app.nextStage({ id: 'x', stages: { transcript: done, speakers: done, units: done, analysis: done, summary: done } })).toBeUndefined();
  expect(app.nextStage({ id: 'x', stages: { transcript: done, speakers: done, units: done, analysis: { status: 'pending' }, summary: { status: 'pending' } } })).toBe('analysis');
  expect(app.nextStage({ id: 'x', stages: { transcript: done, speakers: done, units: { status: 'pending' }, analysis: { status: 'pending' }, summary: { status: 'pending' } } })).toBe('units');
});

test('starting the summary first saves a category fix that is still waiting to be saved', async () => {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { method?: string }) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      const body = url.endsWith('/progress') ? { running: false } : url.endsWith('/summary') ? { run: {} } : { run: { stages: { summary: { status: 'done' } } }, summary: null };
      return { ok: true, json: async () => body };
    })
  );
  const app = new AppState();
  app.runId = 'r1';
  app.labels.set('s0', { id: 's0', function: 'acclaim', functionConfidence: 1, functionProbs: {}, topic: 'policy', topicConfidence: 1, target: 'none', targetConfidence: 1, defenseType: 'not_defense', defenseConfidence: 1 });
  app.setOverride('s0', 'attack');
  await app.startSummary('restart');
  const put = calls.indexOf('PUT /api/runs/r1/overrides');
  const post = calls.indexOf('POST /api/runs/r1/summary');
  expect(put).toBeGreaterThanOrEqual(0);
  expect(post).toBeGreaterThan(put);
});

test('without a seek handler the time of an idea is text, not a button', () => {
  show({ summary, editable: false });
  const times = [...target.querySelectorAll('.idea .ts')];
  expect(times.length).toBeGreaterThan(0);
  expect(times.every((t) => t.tagName === 'SPAN')).toBe(true);
  expect(target.querySelectorAll('button').length).toBe(0);
});
