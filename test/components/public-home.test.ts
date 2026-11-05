// 公開首頁：標題、卡片（最新的在前）、數量、空的清單、讀不到清單
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import PublicHome from '../../src/public/components/PublicHome.svelte';
import type { IndexEntry } from '../../src/public/lib/data.ts';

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
const entry = (id: string, title: string, over: Partial<IndexEntry> = {}): IndexEntry => ({ id, title, videoId: 'Uu0abOLw5bs', candidates: ['甲', '乙'], duration: 372, publishedAt: '2026-10-29T08:00:00.000Z', ...over });
const show = (index: IndexEntry[] | null) => {
  comp = mount(PublicHome, { target, props: { index } });
  flushSync();
};

test('the title, the subtitle, the count and one card for each analysis in the given order', () => {
  show([entry('a', '新的'), entry('b', '舊的', { videoId: null, duration: 5900 })]);
  expect(target.querySelector('h1')!.textContent).toBe('政見發表會逐句分析');
  expect(target.textContent).toContain('一場發表會，一份簡潔報告');
  expect(target.querySelector('#runs-count')!.textContent).toBe('共 2 場');
  expect([...target.querySelectorAll('a.tile')].map((a) => a.getAttribute('data-id'))).toEqual(['a', 'b']);
  expect(target.querySelector('#h-runs')!.textContent).toBe('所有分析');
  expect(target.textContent!.replace(/\s+/g, ' ')).toContain('每一句話的分類由 Jev 模型判斷'); // 原始碼裡換了行：比對時把空白併成一個
});

test('a card shows the thumbnail with the length, the title, the candidates and the publish date, and links to the analysis', () => {
  show([entry('a', '新港市長候選人電視政見發表會'), entry('b', '一小時以上', { videoId: null, duration: 5900 })]);
  const [a, b] = [...target.querySelectorAll<HTMLAnchorElement>('a.tile')];
  expect(a.getAttribute('href')).toBe('/a/a/');
  expect(a.querySelector('img')!.getAttribute('src')).toBe('https://i.ytimg.com/vi/Uu0abOLw5bs/hqdefault.jpg');
  expect(a.querySelector('.len')!.textContent).toBe('6:12');
  expect(a.textContent).toContain('新港市長候選人電視政見發表會');
  expect(a.textContent).toContain('甲、乙');
  expect(a.textContent).toMatch(/2026\/10\/29 發布/);
  expect(b.querySelector('img')).toBeNull(); // 沒有影片：中性的底圖
  expect(b.querySelector('.len')!.textContent).toBe('1:38:20');
});

test('a thumbnail that fails to load falls back to the neutral picture', () => {
  show([entry('a', '縮圖壞了')]);
  target.querySelector('img')!.dispatchEvent(new Event('error'));
  flushSync();
  expect(target.querySelector('img')).toBeNull();
  expect(target.querySelector('.tile-title')!.textContent).toBe('縮圖壞了');
});

test('no analysis: a line that says so, and a count of zero', () => {
  show([]);
  expect(target.querySelector('#runs-empty')!.textContent).toContain('還沒有發佈的分析');
  expect(target.querySelector('#runs-count')!.textContent).toBe('共 0 場');
  expect(target.querySelectorAll('a.tile').length).toBe(0);
});

test('the list cannot be read: an error line and no count', () => {
  show(null);
  expect(target.querySelector('#index-error')!.textContent).toContain('讀不到分析清單');
  expect(target.querySelector('#runs-count')).toBeNull();
});
