// 每一頁的頂部細條：只有名字，連到首頁，沒有 Jev 連線狀態
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import SiteHeader from '../../src/lib/components/SiteHeader.svelte';

let target: HTMLElement;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => target.remove());

test('the header shows the brand as a link to the home page and no connection status', () => {
  const c = mount(SiteHeader, { target });
  flushSync();
  const brand = target.querySelector('a.brand') as HTMLAnchorElement;
  expect(brand.textContent?.trim()).toBe('Debate Analyzer');
  expect(brand.getAttribute('href')).toBe('/');
  expect(target.textContent).not.toMatch(/Jev|已連線|模擬模式|連不到/);
  unmount(c);
});
