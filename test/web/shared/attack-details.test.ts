// 攻擊矩陣的詳細面板：選格子、一次看一句攻擊和回應、上一句／下一句、時間按鈕、手動改類別後更新，也不呼叫 API
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { viewOf } from '../../helpers/analysis-view.ts';
import Stats from '#lib/web/shared/components/Stats.svelte';
import type { Candidate } from '#lib/definition/type/speaker.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';

const candidates: Candidate[] = [
  { id: 'c1', number: 1, name: '甲' },
  { id: 'c2', number: 2, name: '乙' },
  { id: 'c3', number: 3, name: '丙' },
];
const sent = (id: string, idx: number, speaker: string, start: number, text: string): Sentence => ({
  id,
  idx,
  speaker,
  start,
  end: start + 3,
  text,
  cue: idx,
});
const lab = (id: string, fn: string, target = 'none'): [string, Label] => [
  id,
  {
    id,
    function: fn,
    functionConfidence: 0.9,
    functionProbs: {},
    topic: 'policy',
    topicConfidence: 0.9,
    target,
    targetConfidence: 0.9,
    defenseType: fn === 'defense' ? 'denial' : 'not_defense',
    defenseConfidence: 0.9,
  },
];

// 乙攻擊甲兩次（a1 有兩句回應，a2 沒有）、攻擊非候選人一次；丙只有自我宣揚
const sentences = [
  sent('a1', 0, 'c2', 10, '乙的第一次攻擊'),
  sent('d1', 1, 'c1', 12, '甲的第一句回應'),
  sent('d2', 2, 'c1', 14, '甲的第二句回應'),
  sent('a2', 3, 'c2', 20, '乙的第二次攻擊'),
  sent('x1', 4, 'c2', 30, '乙攻擊政府'),
  sent('n1', 5, 'c3', 40, '丙談政見'),
];
const labels = new SvelteMap<string, Label>([
  lab('a1', 'attack', 'c1'),
  lab('d1', 'defense'),
  lab('d2', 'defense'),
  lab('a2', 'attack', 'c1'),
  lab('x1', 'attack', 'other_actor'),
  lab('n1', 'acclaim'),
]);
const parents: Record<string, string> = { d1: 'a1', d2: 'a1' };
const repliesTo = (id: string) => Object.keys(parents).filter((k) => parents[k] === id);

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
let overrides: SvelteMap<string, string>;
let seeks: number[];
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  overrides = new SvelteMap();
  seeks = [];
  fetchSpy = vi.fn(() => Promise.reject(new Error('no network')));
  vi.stubGlobal('fetch', fetchSpy);
  comp = mount(Stats, {
    target,
    props: {
      analysis: viewOf({
        candidates,
        units: sentences,
        labels,
        eff: (id: string) => overrides.get(id) ?? labels.get(id)?.function,
        repliesTo,
      }),
      onSeek: (t: number) => seeks.push(t),
    },
  });
  flushSync();
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
  vi.unstubAllGlobals();
});
const q = (sel: string) => target.querySelector(sel) as HTMLElement;
const panel = () => q('#attack-details').textContent!;
const click = (sel: string) => {
  q(sel).click();
  flushSync();
};

test('the first cell with attacks is selected at the start and the panel shows its first attack', () => {
  expect(q('[data-cell="c2:c1"]').getAttribute('aria-pressed')).toBe('true');
  expect(q('#attack-details .ap-count').textContent).toBe('2 次攻擊');
  expect(q('#atk-index').textContent).toBe('1 / 2');
  expect(panel()).toContain('乙的第一次攻擊');
  expect((q('#atk-prev') as HTMLButtonElement).disabled).toBe(true);
  expect((q('#atk-next') as HTMLButtonElement).disabled).toBe(false);
});

test('only cells with attacks are controls; zero cells and the diagonal are not', () => {
  expect([...target.querySelectorAll('[data-cell]')].map((b) => b.getAttribute('data-cell'))).toEqual([
    'c2:c1',
    'c2:other_actor',
  ]);
  expect(target.querySelectorAll('.cell.zero').length).toBe(7);
  click('.cell.zero');
  expect(q('[data-cell="c2:c1"]').getAttribute('aria-pressed')).toBe('true'); // 沒有變
  expect(q('#attack-details .ap-count').textContent).toBe('2 次攻擊');
});

test('an attack is shown with all its linked replies, with speaker and time; an attack without replies says so', () => {
  const replies = [...target.querySelectorAll('.ap-reply')];
  expect(replies.length).toBe(2);
  expect(replies[0].textContent).toContain('甲的第一句回應');
  expect(replies[0].textContent).toContain('0:12');
  expect(replies[1].textContent).toContain('甲的第二句回應');
  expect(q('#atk-noreply')).toBeNull();
  click('#atk-next');
  expect(panel()).toContain('乙的第二次攻擊');
  expect(q('#atk-noreply').textContent).toContain('沒有找到回應');
  expect(target.querySelectorAll('.ap-reply').length).toBe(0);
});

test('next and previous page through the attacks, the buttons are disabled at the ends, and the arrow keys do the same', () => {
  click('#atk-next');
  expect(q('#atk-index').textContent).toBe('2 / 2');
  expect((q('#atk-next') as HTMLButtonElement).disabled).toBe(true);
  click('#atk-prev');
  expect(q('#atk-index').textContent).toBe('1 / 2');
  q('#attack-details').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  flushSync();
  expect(q('#atk-index').textContent).toBe('2 / 2');
  q('#attack-details').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  flushSync();
  expect(q('#atk-index').textContent).toBe('2 / 2'); // 最後一句不再前進
  q('#attack-details').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  flushSync();
  expect(q('#atk-index').textContent).toBe('1 / 2');
});

test('selecting another cell shows its first attack; a single attack disables both buttons', () => {
  click('#atk-next');
  click('[data-cell="c2:other_actor"]');
  expect(q('#atk-index').textContent).toBe('1 / 1');
  expect(panel()).toContain('乙攻擊政府');
  expect((q('#atk-prev') as HTMLButtonElement).disabled).toBe(true);
  expect((q('#atk-next') as HTMLButtonElement).disabled).toBe(true);
  expect(q('[data-cell="c2:other_actor"]').getAttribute('aria-pressed')).toBe('true');
  click('[data-cell="c2:c1"]');
  expect(q('#atk-index').textContent).toBe('1 / 2');
});

test('times in the panel report a seek; paging and selecting do not', () => {
  click('#atk-next');
  click('#atk-prev');
  click('[data-cell="c2:other_actor"]');
  expect(seeks).toEqual([]);
  click('[data-cell="c2:c1"]');
  (target.querySelectorAll('.ap-reply .ts')[1] as HTMLElement).click();
  expect(seeks).toEqual([14]);
});

test('a manual correction updates the matrix and the panel at once', () => {
  overrides.set('a1', 'other');
  flushSync();
  expect(q('#attack-details .ap-count').textContent).toBe('1 次攻擊');
  expect(q('#atk-index').textContent).toBe('1 / 1');
  expect(panel()).toContain('乙的第二次攻擊');
  overrides.set('a2', 'other');
  flushSync();
  expect(q('[data-cell="c2:c1"]')).toBeNull();
  expect(q('[data-cell="c2:other_actor"]').getAttribute('aria-pressed')).toBe('true'); // 改選另一個有攻擊的格子
  overrides.set('x1', 'other');
  flushSync();
  expect(target.querySelectorAll('[data-cell]').length).toBe(0);
  expect(q('#attack-empty').textContent).toContain('沒有找到任何攻擊');
});

test('read-only use: nothing calls the server', () => {
  for (const b of target.querySelectorAll<HTMLElement>('button')) b.click();
  flushSync();
  expect(fetchSpy).not.toHaveBeenCalled();
});

test('without a seek handler the times of the panel are text, not buttons', () => {
  unmount(comp!);
  comp = mount(Stats, { target, props: { analysis: viewOf({ candidates, units: sentences, labels, repliesTo }) } });
  flushSync();
  const times = [...target.querySelectorAll('#attack-details .ts')];
  expect(times.length).toBeGreaterThan(0);
  expect(times.every((t) => t.tagName === 'SPAN')).toBe(true);
  expect(target.querySelectorAll('[data-seek]').length).toBe(0);
});
