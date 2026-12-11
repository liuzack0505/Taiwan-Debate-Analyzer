// 段落帶：每一輪發言一行，種類是存著的（講者模型建議的或使用者選的）；使用者改種類，交出整份段落（相鄰同一種併成一段，沒分類的不存）；不能分開一輪
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import SectionBand from '#lib/web/workspace/speakers/components/SectionBand.svelte';
import type { Section } from '#lib/rule/exchanges.ts';

const cues = Array.from({ length: 10 }, (_, i) => ({ start: i * 10, end: i * 10 + 10, text: `第${i}段` }));
const turns = [
  { from: 0, to: 1, label: '主持人', color: '#999' },
  { from: 2, to: 3, label: '甲', color: '#c00' },
  { from: 4, to: 5, label: '乙', color: '#00c' },
  { from: 6, to: 7, label: '甲', color: '#c00' },
  { from: 8, to: 9, label: '乙', color: '#00c' },
];

let target: HTMLElement;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => target.remove());
const q = <T extends Element = HTMLElement>(s: string) => target.querySelector<T>(s);
const show = (props: Record<string, unknown>) => {
  const changes: Section[][] = [];
  const jumps: number[] = [];
  const c = mount(SectionBand, {
    target,
    props: {
      cues,
      turns,
      saved: null,
      total: 100,
      onChange: (n: Section[]) => changes.push(n),
      onJump: (f: number) => jumps.push(f),
      ...props,
    },
  });
  flushSync();
  return { c, changes, jumps };
};
const pick = (sel: HTMLSelectElement, value: string) => {
  sel.value = value;
  sel.dispatchEvent(new Event('change', { bubbles: true }));
};
const kinds = () => [...target.querySelectorAll<HTMLSelectElement>('[data-turn-kind]')].map((s) => s.value);

test('every turn is a row with its speaker and opening words, and nothing is classified at first', () => {
  const { c, jumps } = show({});
  expect(target.querySelectorAll('.sb-list li')).toHaveLength(5);
  expect(kinds()).toEqual(['', '', '', '', '']);
  expect(q('#sections-count')!.textContent).toContain('已分類 0 / 5');
  expect(q('[data-turn-merge], [data-turn-split]')).toBeNull(); // 不能分開、也沒有併回
  expect(q('[data-turn="2"]')!.textContent).toContain('甲');
  expect(q('[data-turn="2"]')!.textContent).toContain('第2段第3段');
  q('[data-turn="4"] .sb-text')!.click(); // 整行都可以點
  q('[data-turn="2"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  pick(q<HTMLSelectElement>('[data-turn-kind="0"]')!, 'statement'); // 選單不算點這一行
  expect(jumps).toEqual([4, 2]);
  unmount(c);
});

test('choosing a kind gives the whole list: neighbouring turns of one kind join, unclassified turns are left out', () => {
  const saved: Section[] = [{ from: 2, to: 3, kind: 'cross' }];
  const { c, changes } = show({ saved });
  expect(kinds()).toEqual(['', 'cross', '', '', '']);
  pick(q<HTMLSelectElement>('[data-turn-kind="4"]')!, 'cross');
  expect(changes[0]).toEqual([{ from: 2, to: 5, kind: 'cross' }]);
  pick(q<HTMLSelectElement>('[data-turn-kind="2"]')!, '');
  expect(changes[1]).toEqual([]);
  expect(saved).toEqual([{ from: 2, to: 3, kind: 'cross' }]); // 傳進來的不會被改到
  unmount(c);
});

test('read only: the kinds are text and there are no selects', () => {
  const { c } = show({ saved: [{ from: 0, to: 1, kind: 'statement' }], editable: false, onJump: undefined });
  expect(target.querySelectorAll('select, button')).toHaveLength(0);
  expect(target.textContent).toContain('申論');
  expect(target.textContent).toContain('未分類');
  unmount(c);
});

test('the band has a legend that names each mark: the three kinds and unclassified', () => {
  const { c } = show({});
  const items = [...target.querySelectorAll<HTMLElement>('#sections-legend li')];
  expect(items.map((li) => li.dataset.legend)).toEqual(['statement', 'question', 'cross', 'none']);
  expect(items.map((li) => li.textContent!.trim())).toEqual(['申論', '提問', '交叉詰問', '未分類']);
  // 圖例的記號和段落帶的記號是同一個 class
  expect(items.map((li) => li.querySelector('.sb-seg')!.className)).toEqual([
    'sb-seg k-statement',
    'sb-seg k-question',
    'sb-seg k-cross',
    'sb-seg k-none',
  ]);
  unmount(c);
});
