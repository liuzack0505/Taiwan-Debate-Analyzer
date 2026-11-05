// 公開頁：第 2 版的資料包有交鋒，卡片寫出「提問」和每位候選人的回答，滑鼠、鍵盤、手機點一下都會顯示整條回應鏈；
// 第 1 版的舊資料包照樣讀得出來，沒有交鋒也不出錯；一個很長的單位整段時間都是目前這一個
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import PublicAnalysis from '../../src/public/components/PublicAnalysis.svelte';
import SentenceStage from '../../src/public/components/SentenceStage.svelte';
import { toView } from '../../src/public/lib/adapt.ts';
import { fixtureBundle, fixtureBundleExchanges, fixtureBundleV1 } from '../helpers/examples.ts';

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
const q = (s: string) => target.querySelector<HTMLElement>(s);
const show = async (bundle = fixtureBundleExchanges('x', '辯論')) => {
  comp = mount(SentenceStage, { target, props: { view: toView(bundle), videoId: 'Uu0abOLw5bs' } });
  flushSync();
  await vi.advanceTimersByTimeAsync(10);
  flushSync();
};
const hover = (id: string) => {
  q(`[data-sentence="${id}"]`)!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
  flushSync();
};
const steps = () => [...target.querySelectorAll('#hc-chain [data-step]')].map((e) => e.getAttribute('data-step'));

test('hovering a question shows the whole chain: the question, both answers, and the follow-ups, in time order, across sections', async () => {
  await show();
  hover('s3');
  const card = q('#hover-card')!.textContent!;
  expect(card).toContain('提問');
  expect(card).toContain('林志明的回答有回答');
  expect(card).toContain('陳美玲的回答沒有回答・轉而談自己的政治論點');
  expect(steps()).toEqual(['s3', 's4', 's5', 's7', 's8', 's9']); // 提問段的問題，一路到交叉詰問段的追問
  expect(q('[data-step="s3"]')!.getAttribute('aria-current')).toBe('true');
  expect(q('[data-step="s9"]')!.textContent).toContain('追問：質疑回答');
  // 提詞機裡標出鏈上的單位
  expect([...target.querySelectorAll('.prow.in-chain .psent')].map((e) => e.getAttribute('data-sentence'))).toEqual(['s3', 's4', 's5', 's7', 's8', 's9']);
});

test('hovering an answer in the middle shows the same whole chain; a step plays the video from its time', async () => {
  await show();
  hover('s8');
  expect(steps()).toEqual(['s3', 's4', 's5', 's7', 's8', 's9']);
  q('[data-step="s4"] [data-chain-seek]')!.click();
  expect(seeks).toEqual([85]);
});

test('a reply that crosses sections is a chain of its own; a unit in no chain shows no chain', async () => {
  await show();
  hover('s6');
  expect(steps()).toEqual(['s2', 's6']); // 申論裡的攻擊，交叉詰問段才回應
  hover('s1');
  expect(q('#hc-chain')).toBeNull();
});

test('keyboard focus and a tap on a phone show the chain; a tap elsewhere closes it', async () => {
  await show();
  q('[data-sentence="s7"]')!.dispatchEvent(new FocusEvent('focus'));
  flushSync();
  expect(steps()).toContain('s7');
  q('[data-sentence="s7"]')!.dispatchEvent(new FocusEvent('blur'));
  flushSync();
  const tap = new Event('pointerup', { bubbles: true }) as PointerEvent;
  Object.defineProperty(tap, 'pointerType', { value: 'touch' });
  q('[data-sentence="s5"]')!.dispatchEvent(tap);
  flushSync();
  expect(steps()).toContain('s5');
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  flushSync();
  expect(q('#hover-card')).toBeNull();
});

test('a version 1 bundle is read: no speech acts, no judgments, no chains, and the old flags are not shown', async () => {
  const b = fixtureBundleV1('y', '舊的');
  expect(b.version).toBe(1);
  const v = toView(b);
  expect(v.hasExchanges).toBe(false);
  expect([...v.labels.values()].every((l) => l.speechAct === undefined)).toBe(true);
  await show(b);
  hover('s1');
  const card = q('#hover-card')!.textContent!;
  expect(card).not.toContain('具體證據');
  expect(card).not.toContain('提問');
  expect(q('#hc-chain')).toBeNull();
});

test('a long unit stays current for its whole time range', async () => {
  const b = fixtureBundle('z', '長');
  // 第二個單位講了很久（到 200 秒），後面的單位都往後移
  b.sentences = b.sentences.map((s, i) => (i === 1 ? { ...s, end: 200 } : i > 1 ? { ...s, start: s.start + 200, end: s.end + 200 } : s));
  await show(b);
  for (const t of [26, 100, 180]) {
    time = t;
    await vi.advanceTimersByTimeAsync(300);
    flushSync();
    expect(q('.prow.current .psent')!.getAttribute('data-sentence')).toBe('s1');
  }
});

test('the analysis page shows the exchanges read-only for a bundle with chains, and no panel for an old bundle', async () => {
  comp = mount(PublicAnalysis, { target, props: { bundle: fixtureBundleExchanges('x', '辯論') } });
  flushSync();
  expect(q('#exchanges')).not.toBeNull();
  expect(target.querySelectorAll('#exchanges select')).toHaveLength(0);
  expect(q('#section-filter')).not.toBeNull();
  unmount(comp);
  comp = mount(PublicAnalysis, { target, props: { bundle: fixtureBundleV1('y', '舊的') } });
  flushSync();
  expect(q('#exchanges')).toBeNull();
  expect(q('#section-filter')).toBeNull();
});
