// 段落帶：每一輪發言一行，一開始都沒分類；使用者選種類、從某一句分開或併回，交出整份段落和分開點（相鄰同一種併成一段，沒分類的不存）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import SectionBand from '../../src/lib/components/SectionBand.svelte';
import type { Section } from '../../src/lib/shared/exchanges.ts';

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
  const changes: { sections: Section[]; breaks: number[] }[] = [];
  const jumps: number[] = [];
  const c = mount(SectionBand, { target, props: { cues, turns, saved: null, total: 100, onChange: (n: { sections: Section[]; breaks: number[] }) => changes.push(n), onJump: (f: number) => jumps.push(f), ...props } });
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
  expect(q('[data-turn-merge]')).toBeNull(); // 沒有分開過：沒有併回
  expect(q('[data-turn="2"]')!.textContent).toContain('甲');
  expect(q('[data-turn="2"]')!.textContent).toContain('第2段第3段');
  q<HTMLButtonElement>('[data-turn="4"] .sb-time')!.click();
  expect(jumps).toEqual([4]);
  unmount(c);
});

test('choosing a kind gives the whole list: neighbouring turns of one kind join, unclassified turns are left out', () => {
  const saved: Section[] = [{ from: 2, to: 3, kind: 'cross' }];
  const { c, changes } = show({ saved });
  expect(kinds()).toEqual(['', 'cross', '', '', '']);
  pick(q<HTMLSelectElement>('[data-turn-kind="4"]')!, 'cross');
  expect(changes[0]).toEqual({ sections: [{ from: 2, to: 5, kind: 'cross' }], breaks: [] });
  pick(q<HTMLSelectElement>('[data-turn-kind="2"]')!, '');
  expect(changes[1]).toEqual({ sections: [], breaks: [] });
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

test('a turn can be split at one of its sentences; the new row starts unclassified like the rest, keeps no kind of its own, and can be merged back', () => {
  const { c, changes } = show({});
  const cut = q<HTMLSelectElement>('[data-turn-split="2"]')!;
  expect([...cut.options].map((o) => o.value)).toEqual(['', '3']); // 第一句以外的句子
  pick(cut, '3');
  expect(changes[0]).toEqual({ sections: [], breaks: [3] }); // 沒分類也交出分開點
  unmount(c);

  // 存著的分開點：兩行；後一行可以分類、可以併回
  const again = show({ breaks: [3], saved: [{ from: 2, to: 2, kind: 'statement' }] });
  expect(target.querySelectorAll('.sb-list li')).toHaveLength(6);
  expect(kinds().slice(1, 3)).toEqual(['statement', '']);
  pick(q<HTMLSelectElement>('[data-turn-kind="3"]')!, 'cross');
  expect(again.changes[0]).toEqual({ sections: [{ from: 2, to: 2, kind: 'statement' }, { from: 3, to: 3, kind: 'cross' }], breaks: [3] });
  q<HTMLButtonElement>('[data-turn-merge="3"]')!.click();
  expect(again.changes[1]).toEqual({ sections: [{ from: 2, to: 3, kind: 'statement' }], breaks: [] }); // 合起來用上一行的種類
  unmount(again.c);
});
