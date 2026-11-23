// 公開的探索頁：和本機網站同一個探索頁元件，資料從資料包來；唯讀（沒有「這不是回應」、判斷不是選單）、
// 卡片沒有信心、返回連結回統計頁、找不到這筆、不送任何請求
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { fixtureBundleExchanges } from '../helpers/examples.ts';
import PublicExplore from '../../src/public/components/PublicExplore.svelte';

let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  fetchSpy = vi.fn(() => Promise.reject(new Error('no network')));
  vi.stubGlobal('fetch', fetchSpy);
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => {
  if (c) unmount(c);
  c = null;
  target.remove();
});
const q = (s: string) => target.querySelector<HTMLElement>(s)!;
const all = (s: string) => [...target.querySelectorAll<HTMLElement>(s)];
const click = (s: string) => {
  q(s).click();
  flushSync();
};
const bundle = fixtureBundleExchanges('abc', '市長候選人辯論會');
const show = (b: typeof bundle | null) => {
  c = mount(PublicExplore, { target, props: { id: 'abc', bundle: b } });
  flushSync();
};

test('the page is the explore page: the title, the transcript, the panel tabs, and a link back to the statistics page', () => {
  show(bundle);
  expect(q('#explore h1').textContent).toBe('市長候選人辯論會');
  expect(q('#explore-back').getAttribute('href')).toBe('/a/abc/');
  expect(q('#explore-back').textContent).toContain('回到統計');
  expect(all('[data-mode]').map((t) => t.dataset.mode)).toEqual(['composition', 'chains', 'attacks', 'conclusion', 'video']);
  expect(target.textContent).toContain('請問兩位候選人，怎麼改善大家的通勤？');
});

test('the chain mode is read-only: tags from the links of the bundle, no control that changes a link or a verdict', () => {
  show(bundle);
  click('[data-mode="chains"]');
  const rows = all('[data-chain-row]');
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.map((r) => r.dataset.chainRow)).toEqual(['p1', 'p2']);
  expect(q('[data-mode="chains"]').textContent).toBe('討論點');
  click('[data-chain-row="p1"]');
  expect(q('#chain-name').textContent).toBe('改善通勤的做法');
  // 主持人的問題是「問」，候選人的回答是「回應」，被回應的指控是「攻擊」，對回答的質疑是「反應」；標籤從資料包的 links 算，和 app 同一支
  expect(all('[data-tree-row]').map((r) => r.dataset.treeRow)).toEqual(['s2', 's6', 's3', 's4', 's5']);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  click('[data-chain-row="p2"]');
  expect(q('#chain-name').textContent).toBe('捷運的經費');
  expect(all('[data-tree-row]').map((r) => r.dataset.treeRow)).toEqual(['s7', 's8', 's9']);
  click('[data-chain-unit="s8"]');
  expect(all('[data-unlink], [data-restore], select, #chain-edit-hint, #chain-undo, .edit-mark, [data-point-picker], #chain-body a').length).toBe(0);
  // 判斷只在卡片的摘要和連線的卡片，樹的列上沒有
  expect(all('[data-verdict-key]').length).toBe(0);
  expect(q('#chain-body .vd-sum, #chain-body .vd-ico, #verdict-legend')).toBeNull();
});

test('nothing on the page starts work or changes data, and no request is made', () => {
  show(bundle);
  for (const m of ['composition', 'chains', 'attacks', 'conclusion']) {
    click(`[data-mode="${m}"]`);
    for (const b of all('#explore-panel button')) b.click();
    flushSync();
  }
  expect(all('select, input, textarea, [data-export], #publish-control, #analyze, #start-summary').length).toBe(0);
  expect(fetchSpy).not.toHaveBeenCalled();
});

test('an analysis that is not found says so and links home', () => {
  show(null);
  expect(q('#not-found').textContent).toContain('找不到這筆分析');
  expect(q('.public-explore-none a').getAttribute('href')).toBe('/');
  expect(target.querySelector('#explore')).toBeNull();
});
