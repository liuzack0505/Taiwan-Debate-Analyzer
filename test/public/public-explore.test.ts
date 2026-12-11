// 公開的探索頁：和本機網站同一個探索頁元件，資料從資料包來；唯讀（沒有「這不是回應」、判斷不是選單）、
// 返回連結回統計頁、找不到這筆、不送任何請求
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { fixtureBundleExchanges } from '../helpers/examples.ts';
import PublicExplore from '../../src/public/components/PublicExplore.svelte';

let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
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
  expect(all('[data-mode]').map((t) => t.dataset.mode)).toEqual([
    'composition',
    'chains',
    'attacks',
    'conclusion',
    'video',
  ]);
  expect(target.textContent).toContain('請問兩位候選人，怎麼改善大家的通勤？');
});

test('the chain mode is read-only: the graph from the links of the bundle, no control that changes a link', () => {
  show(bundle);
  click('[data-mode="chains"]');
  const rows = all('[data-chain-row]');
  expect(rows.map((r) => r.dataset.chainRow)).toEqual(['p1', 'p2']);
  expect(q('[data-mode="chains"]').textContent).toBe('討論點');
  // 第一個討論點選了：畫布是它的圖（和 app 同一個元件，從資料包的 links 算）
  expect(q('#explore').dataset.section).toBe('graph');
  expect(q('#chain-name').textContent).toBe('改善通勤的做法');
  expect(q('#ex-graph').dataset.point).toBe('p1');
  expect(all('[data-point-unit]').map((r) => r.dataset.pointUnit)).toEqual(['s2', 's3', 's4', 's5', 's6']);
  click('[data-chain-row="p2"]');
  expect(q('#chain-name').textContent).toBe('捷運的經費');
  expect(all('[data-point-unit]').map((r) => r.dataset.pointUnit)).toEqual(['s7', 's8', 's9']);
  // 方塊上的按鈕：到逐字稿的那個單位
  click('[data-locate="s8"]');
  expect(q('#explore').dataset.section).toBe('article');
  expect(q('.u[data-unit="s8"]').classList.contains('focus')).toBe(true);
  expect(
    all(
      '[data-unlink], [data-restore], select, #chain-edit-hint, #chain-undo, .edit-mark, [data-point-picker], #chain-body a',
    ).length,
  ).toBe(0);
  // 沒有任何回答判斷
  expect(q('[data-verdict-key], .vd-sum, .vd-ico, .vd-chip, #verdict-legend')).toBeNull();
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
