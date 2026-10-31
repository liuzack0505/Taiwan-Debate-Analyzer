// 公開頁的逐句分類：跟著影片的目前這一句、漸淡、類別顏色、點一句跳影片、手動捲動停止跟隨、浮動卡片（滑鼠和鍵盤）、沒有影片
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fixtureBundle } from '../helpers/examples.ts';
import SentenceStage from '../../src/public/components/SentenceStage.svelte';
import { toView } from '../../src/public/lib/adapt.ts';

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
let time = 0;
let seeks: number[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  target = document.createElement('div');
  document.body.append(target);
  time = 0;
  seeks = [];
  Element.prototype.scrollTo ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  // YouTube 播放器的替身：時間由 time 決定，跳影片記在 seeks
  (window as unknown as { YT: unknown }).YT = {
    Player: class {
      constructor(_el: unknown, opts: { events?: { onReady?: () => void } }) {
        setTimeout(() => opts.events?.onReady?.(), 0);
      }
      getCurrentTime() {
        return time;
      }
      seekTo(t: number) {
        seeks.push(t);
        time = t;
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
  delete (window as unknown as { YT?: unknown }).YT;
});
const bundle = fixtureBundle('x', '測試');
const show = async (videoId: string | null = 'Uu0abOLw5bs') => {
  comp = mount(SentenceStage, { target, props: { view: toView(bundle), videoId } });
  flushSync();
  await vi.advanceTimersByTimeAsync(10);
  flushSync();
};
const tick = async (t: number) => {
  time = t;
  await vi.advanceTimersByTimeAsync(300);
  flushSync();
};
const q = (s: string) => target.querySelector<HTMLElement>(s);
const row = (i: number) => q(`[data-row="${i}"]`)!;

test('the current sentence follows the video time; the ones around it fade the farther they are', async () => {
  await show();
  expect(target.querySelector('.prow.current')).toBeNull();
  await tick(46); // s2 在 45 秒開始
  expect(q('.prow.current')!.getAttribute('data-row')).toBe('2');
  expect(row(1).className).toContain('d1');
  expect(row(3).className).toContain('d1');
  expect(row(0).className).toContain('d2');
  expect(row(9).className).toContain('d3');
  await tick(105); // s5
  expect(q('.prow.current')!.getAttribute('data-row')).toBe('5');
});

test('each sentence has the color class of its category and shows its speaker and time', async () => {
  await show();
  expect(q('[data-sentence="s1"]')!.className).toContain('acclaim');
  expect(q('[data-sentence="s3"]')!.className).toContain('attack');
  expect(q('[data-sentence="s4"]')!.className).toContain('defense');
  expect(q('[data-sentence="s0"]')!.className).toContain('none'); // 主持人的句子沒有分類
  expect(row(3).textContent).toContain('陳美玲');
  expect(row(3).querySelector('.ts')!.textContent).toBe('1:05');
  expect(q('.legend-row')!.textContent).toContain('自我宣揚');
  expect(target.querySelectorAll('.cat-bar span').length).toBeGreaterThan(1);
});

test('a click on a sentence or its time moves the video to it', async () => {
  await show();
  q('[data-sentence="s3"]')!.click();
  flushSync();
  expect(seeks).toEqual([65]);
  expect(q('.prow.current')!.getAttribute('data-row')).toBe('3');
  row(6).querySelector<HTMLElement>('.ts')!.click();
  expect(seeks).toEqual([65, 125]);
});

test('scrolling by hand stops following; the follow button returns', async () => {
  await show();
  expect(q('#follow')!.getAttribute('aria-pressed')).toBe('true');
  q('#prompter')!.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
  flushSync();
  expect(q('#follow')!.getAttribute('aria-pressed')).toBe('false');
  q('#follow')!.click();
  flushSync();
  expect(q('#follow')!.getAttribute('aria-pressed')).toBe('true');
});

test('the floating card for an attack sentence: category, time, speaker, topic, target and evidence', async () => {
  await show();
  expect(q('#hover-card')).toBeNull();
  q('[data-sentence="s3"]')!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
  flushSync();
  const t = q('#hover-card')!.textContent!;
  expect(t).toContain('攻擊');
  expect(t).toContain('1:05–1:15');
  expect(t).toContain('陳美玲');
  expect(t).toContain('政策');
  expect(t).toContain('攻擊對象');
  expect(t).toContain('林志明');
  expect(t).toContain('具體證據');
  expect(t).toContain('沒有');
  expect(t).not.toContain('防禦方式');
  expect(q('#hc-play')!.textContent).toBe('從這一句開始播放');
  q('#hc-play')!.click();
  expect(seeks).toEqual([65]);
});

test('the card for a defense sentence also has the defense type; an attack on a non-candidate says so', async () => {
  await show();
  q('[data-sentence="s4"]')!.dispatchEvent(new MouseEvent('mouseenter'));
  flushSync();
  expect(q('#hover-card')!.textContent).toContain('防禦方式');
  expect(q('#hover-card')!.textContent).toContain('否認');
  q('[data-sentence="s8"]')!.dispatchEvent(new MouseEvent('mouseenter'));
  flushSync();
  expect(q('#hover-card')!.textContent).toContain('非候選人');
});

test('keyboard focus shows the same card, and the card closes when the focus leaves', async () => {
  await show();
  q('[data-sentence="s3"]')!.dispatchEvent(new FocusEvent('focus'));
  flushSync();
  expect(q('#hover-card')!.textContent).toContain('攻擊對象');
  q('[data-sentence="s3"]')!.dispatchEvent(new FocusEvent('blur', { relatedTarget: null }));
  flushSync();
  expect(q('#hover-card')).toBeNull();
});

test('the card is not over the current sentence: it is not a child of the scrolling area and has its own position', async () => {
  await show();
  await tick(46);
  q('[data-sentence="s3"]')!.dispatchEvent(new MouseEvent('mouseenter'));
  flushSync();
  const card = q('#hover-card')!;
  expect(q('#prompter')!.contains(card)).toBe(false);
  expect(card.style.top).toMatch(/px$/);
  expect(card.style.left).toMatch(/px$/);
});

test('without a video: no video, no follow button, the sentences are still listed', async () => {
  await show(null);
  expect(q('#stage-video')).toBeNull();
  expect(q('#follow')).toBeNull();
  expect(target.querySelectorAll('.prow').length).toBe(bundle.sentences.length);
});
