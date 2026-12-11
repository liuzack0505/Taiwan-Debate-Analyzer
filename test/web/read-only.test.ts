// 結果元件的唯讀模式（之後的公開網站用）：只用存好的資料畫，沒有任何修改的控制項，也不呼叫 API
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { labeled, whoOf } from '#lib/web/util.ts';
import SentenceList from '#lib/web/workspace/analysis/components/SentenceList.svelte';
import { viewOf } from '../helpers/analysis-view.ts';
import Stats from '#lib/web/shared/components/Stats.svelte';
import Transcript from '#lib/web/workspace/speakers/components/Transcript.svelte';
import { buildSentences, marksFromSpeakers } from '#lib/rule/segment.ts';
import type { Cue } from '#lib/definition/type/cue.ts';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Label } from '#lib/definition/type/unit.ts';

// 一筆「存好的」分析：範例資料的逐字稿和講者，每句都有標記結果
const sample = JSON.parse(readFileSync(path.join(process.cwd(), 'static/sample.json'), 'utf8')) as {
  cues: Cue[];
  candidates: { name: string; number?: number }[];
  speakers: string[];
};
const candidates: Candidate[] = sample.candidates.map((c, i) => ({
  id: `c${i + 1}`,
  number: c.number ?? null,
  name: c.name,
}));
const sentences = buildSentences(sample.cues, sample.speakers, { version: 3 });
const fns = ['acclaim', 'attack', 'defense', 'other'];
const labels = new Map<string, Label>(
  sentences
    .filter((s) => s.speaker.startsWith('c'))
    .map((s, k) => [
      s.id,
      {
        id: s.id,
        function: fns[k % 4],
        functionConfidence: k % 5 === 0 ? 0.4 : 0.9,
        functionProbs: {},
        topic: 'policy',
        topicConfidence: 0.9,
        target: k % 4 === 1 ? 'c2' : 'none',
        targetConfidence: 0.9,
        defenseType: k % 4 === 2 ? 'denial' : 'not_defense',
        defenseConfidence: 0.9,
      },
    ]),
);
const overrides = new Map([[sentences.find((s) => labels.has(s.id))!.id, 'other']]);
const eff = (id: string) => overrides.get(id) ?? labels.get(id)?.function;
const who = (id: string) => whoOf(candidates, id);
const L = (_k: string, key: string) => key;
const cands = labeled(candidates);

let target: HTMLElement;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  fetchSpy = vi.fn(() => Promise.reject(new Error('no network in read-only mode')));
  vi.stubGlobal('fetch', fetchSpy);
  // jsdom 沒有這兩個：逐字稿會用來捲動
  Element.prototype.scrollTo ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => {
  target.remove();
  vi.unstubAllGlobals();
});
// 點過所有按鈕和文字，也不會有任何網路請求
function clickEverything() {
  for (const el of target.querySelectorAll<HTMLElement>('button, .txt, .turn-head, td, p')) el.click();
  flushSync();
}

test('Transcript read-only: no turn menu, no removable or draggable banners; clicking a sentence only reports a seek', () => {
  const seeks: number[] = [];
  const picks: number[] = [];
  const c = mount(Transcript, {
    target,
    props: {
      cues: sample.cues,
      speakers: sample.speakers,
      turnMarks: marksFromSpeakers(sample.speakers),
      who,
      editable: false,
      onSeek: (i: number) => seeks.push(i),
      onPick: (i: number) => picks.push(i),
    },
  });
  flushSync();
  expect(target.querySelectorAll('#transcript .line').length).toBe(sample.cues.length);
  expect(target.querySelectorAll('.turn').length).toBeGreaterThan(5);
  expect(target.querySelectorAll('[data-point], [data-first], [draggable="true"], .tp-x, .removable').length).toBe(0);
  expect(target.querySelector('.txt[title]')).toBeNull();
  (target.querySelector('.line[data-i="7"] .txt') as HTMLElement).click();
  expect(seeks).toEqual([7]);
  expect(picks).toEqual([]);
  clickEverything();
  expect(picks).toEqual([]);
  expect(fetchSpy).not.toHaveBeenCalled();
  unmount(c);
});

test('Stats read-only: composition and who attacks whom (with its detail panel) render from the saved data', () => {
  const c = mount(Stats, { target, props: { analysis: viewOf({ candidates, units: sentences, labels, eff }) } });
  flushSync();
  expect(target.querySelectorAll('.comp-name').length).toBe(3);
  expect(target.querySelectorAll('table.matrix tbody tr').length).toBe(3);
  expect(target.querySelector('#attack-details')).not.toBeNull();
  expect(target.querySelector('.profile')).toBeNull(); // 設計稿沒有候選人檔案
  expect(target.querySelectorAll('select, input, textarea').length).toBe(0);
  clickEverything();
  expect(fetchSpy).not.toHaveBeenCalled();
  unmount(c);
});

test('SentenceList read-only: categories are shown as text, not as selects; filters still work', () => {
  const c = mount(SentenceList, {
    target,
    props: { sentences, labels, eff, cands, who, L, editable: false, pageSize: 1000 },
  });
  flushSync();
  const rows = target.querySelectorAll('#sentence-list tbody tr[data-sentence]');
  expect(rows.length).toBe(labels.size);
  expect(target.querySelectorAll('select.fn-select').length).toBe(0);
  expect(target.querySelectorAll('.fn-pill').length).toBe(labels.size);
  // 篩選（只是畫面上的，不算修改）
  target.querySelector<HTMLElement>('[data-filter-fn="attack"]')!.click();
  flushSync();
  const shown = [...target.querySelectorAll('.fn-pill')].map((e) => e.textContent!.trim());
  expect(shown.length).toBeGreaterThan(0);
  expect(new Set(shown)).toEqual(new Set(['attack']));
  clickEverything();
  expect(fetchSpy).not.toHaveBeenCalled();
  unmount(c);
});

test('the editable SentenceList does render the override selects (the flag is what turns them off)', () => {
  const c = mount(SentenceList, {
    target,
    props: { sentences, labels, eff, cands, who, L, editable: true, pageSize: 1000 },
  });
  flushSync();
  expect(target.querySelectorAll('select.fn-select').length).toBe(labels.size);
  unmount(c);
});

test('SentenceList shows a page of rows at a time and "顯示更多" adds the next page', () => {
  const c = mount(SentenceList, {
    target,
    props: { sentences, labels, eff, cands, who, L, editable: false, pageSize: 5 },
  });
  flushSync();
  expect(target.querySelectorAll('#sentence-list tbody tr[data-sentence]').length).toBe(5);
  expect(target.querySelector('#sentence-count')!.textContent).toBe(`顯示 5 / ${labels.size} 句`);
  target.querySelector<HTMLElement>('#sentence-more')!.click();
  flushSync();
  expect(target.querySelectorAll('#sentence-list tbody tr[data-sentence]').length).toBe(10);
  unmount(c);
});
