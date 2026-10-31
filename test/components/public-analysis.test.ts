// 公開的分析頁：各部分和順序、候選人、沒有信心／下載／修改的控制項、沒有摘要、找不到、時間按鈕讓影片播放、換組不動影片
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fixtureBundle } from '../helpers/examples.ts';
import PublicAnalysis from '../../src/public/components/PublicAnalysis.svelte';

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
let seeks: number[] = [];
let scrolled = 0;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers();
  target = document.createElement('div');
  document.body.append(target);
  seeks = [];
  scrolled = 0;
  Element.prototype.scrollTo ??= () => {};
  Element.prototype.scrollIntoView = () => void scrolled++;
  fetchSpy = vi.fn(() => Promise.reject(new Error('no network')));
  vi.stubGlobal('fetch', fetchSpy);
  (window as unknown as { YT: unknown }).YT = {
    Player: class {
      constructor(_el: unknown, opts: { events?: { onReady?: () => void } }) {
        setTimeout(() => opts.events?.onReady?.(), 0);
      }
      getCurrentTime() {
        return 0;
      }
      seekTo(t: number) {
        seeks.push(t);
      }
      playVideo() {}
      destroy() {}
    },
  };
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as unknown as { YT?: unknown }).YT;
});
const show = async (props: ComponentProps<typeof PublicAnalysis>) => {
  comp = mount(PublicAnalysis, { target, props });
  flushSync();
  await vi.advanceTimersByTimeAsync(10);
  flushSync();
};
const q = (s: string) => target.querySelector<HTMLElement>(s);
const bundle = fixtureBundle('x', '新港市長候選人電視政見發表會');

test('header: back link, publish date, title and the candidate chips', async () => {
  await show({ bundle, publishedAt: '2026-10-29T08:00:00.000Z' });
  expect(q('a.back')!.getAttribute('href')).toBe('/');
  expect(q('a.back')!.textContent).toContain('所有分析');
  expect(q('#published')!.textContent).toBe('2026/10/29 發布');
  expect(q('h1')!.textContent).toBe('新港市長候選人電視政見發表會');
  expect([...target.querySelectorAll('.pchip')].map((c) => c.textContent)).toEqual(['1林志明', '2陳美玲', '3張建國']);
});

test('the parts come in this order: summary, composition, attack table with panel, sentence classification', async () => {
  await show({ bundle, publishedAt: null });
  const ids = ['#h-policy', '#h-overview', '#h-matrix', '#attack-details', '#h-stage'];
  const nodes = ids.map((i) => q(i)!);
  nodes.forEach((n, i) => expect(n, ids[i]).not.toBeNull());
  for (let i = 1; i < nodes.length; i++) expect(nodes[i - 1].compareDocumentPosition(nodes[i]) & Node.DOCUMENT_POSITION_FOLLOWING, `${ids[i - 1]} before ${ids[i]}`).toBeTruthy();
  expect(q('#published')).toBeNull(); // 沒有發佈日期就不顯示
  expect(q('#h-overview ~ .intro')!.textContent).toContain('每位候選人的句子，分成');
});

test('summary cards: one for each candidate with its directions and one time for each idea', async () => {
  await show({ bundle });
  expect(target.querySelectorAll('.summary-cand').length).toBe(3);
  const c1 = q('[data-cand="c1"]')!;
  expect([...c1.querySelectorAll('h4')].map((h) => h.textContent)).toEqual(['交通', '托育']);
  expect([...c1.querySelectorAll('.idea')].map((i) => i.querySelectorAll('.ts').length)).toEqual([1, 1]);
  expect(c1.querySelector('.ts')!.textContent).toBe('0:25'); // s1 的開頭
});

test('nothing that changes data and nothing about confidence: no downloads, dropdowns, notices, publish control or confidence', async () => {
  await show({ bundle });
  expect(target.querySelectorAll('[data-export], select, .notice, #publish-control, #start-summary, input, textarea').length).toBe(0);
  expect(target.textContent).not.toMatch(/信心|建議複查|下載|發佈|修正/);
});

test('without a summary there is no summary part', async () => {
  await show({ bundle: { ...bundle, summary: null } });
  expect(q('#public-summary')).toBeNull();
  expect(q('#h-overview')).not.toBeNull();
});

test('an analysis that is not found says so and links home', async () => {
  await show({ bundle: null });
  expect(q('#not-found')!.textContent).toContain('找不到這筆分析');
  expect(q('#not-found a')!.getAttribute('href')).toBe('/');
  expect(q('#sentence-stage')).toBeNull();
});

test('times in the summary and in the attack panel scroll to the video and play from that sentence; paging and choosing a cell do not', async () => {
  await show({ bundle });
  const before = scrolled;
  q('[data-cand="c1"] .ts')!.click();
  expect(seeks).toEqual([25]);
  expect(scrolled).toBeGreaterThan(before); // 捲到影片
  // 攻擊面板：第一格有攻擊（陳美玲 → 林志明 兩次）
  expect(q('#atk-index')!.textContent).toBe('1 / 2');
  q('#atk-next')!.click();
  q('#atk-prev')!.click();
  q('[data-cell="c2:c1"]')!.click();
  flushSync();
  expect(seeks).toEqual([25]); // 換組、選格子都沒有動影片
  q('#attack-details .ap-line .ts')!.click();
  expect(seeks.length).toBe(2);
  expect(seeks[1]).toBe(65);
});

test('read only: clicking every button makes no request', async () => {
  await show({ bundle });
  for (const b of target.querySelectorAll<HTMLElement>('button')) b.click();
  flushSync();
  await vi.advanceTimersByTimeAsync(10);
  expect(fetchSpy).not.toHaveBeenCalled();
});
