// 第 4 步的結果分成三個分頁：統計、單位、討論點。一次只顯示一個；方向鍵換分頁；分頁記在網址；「只看這 N 句」到單位分頁
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';
import { FUNCTION_LABELS, SECTION_LABELS } from '#lib/definition/label.ts';

const goto = vi.fn(async (_url: string, _opts?: unknown) => {});
vi.mock('$app/navigation', () => ({ goto: (url: string, opts?: unknown) => goto(url, opts) }));
const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { default: Results } = await import('#lib/web/workspace/analysis/components/Results.svelte');
const { parseTab } = await import('#lib/web/util.ts');

const texts = ['請問捷運的錢從哪裡來？', '中央會補助。', '我的對手說錯了。', '我沒有說錯。'];
const speakers = ['c1', 'c2', 'c1', 'c2'];
const units: Sentence[] = texts.map((text, idx) => ({
  id: `s${idx}`,
  idx,
  speaker: speakers[idx],
  start: idx * 30,
  end: idx * 30 + 20,
  text,
  cue: idx,
}));
const lab = (id: string, conf: number): Label => ({
  id,
  function: 'acclaim',
  functionConfidence: conf,
  functionProbs: {},
  topic: 'policy',
  topicConfidence: 0.9,
  target: 'none',
  targetConfidence: 0.9,
  defenseType: 'not_defense',
  defenseConfidence: 0.9,
});

let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  goto.mockClear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } })),
  );
  app.runId = 'r1';
  app.view = 'run';
  app.assignment.candidates = [
    { id: 'c1', number: 1, name: '林志明' },
    { id: 'c2', number: 2, name: '陳美玲' },
  ] as typeof app.assignment.candidates;
  app.config = {
    lowConfidence: 0.5,
    labels: { function: FUNCTION_LABELS, section: SECTION_LABELS },
  } as unknown as typeof app.config;
  app.results.sentences = units;
  app.results.labels.clear();
  units.forEach((u, i) => app.results.labels.set(u.id, lab(u.id, i === 3 ? 0.3 : 0.9)));
  app.results.edits.clear();
  app.results.links.clear();
  app.results.links.set('s0', { asks: true });
  app.results.links.set('s1', { replies: [{ unit: 's0', spans: [] }] });
  app.results.links.set('s2', {});
  app.results.links.set('s3', { replies: [{ unit: 's2', spans: [] }] });
  app.results.points = [
    { id: 'p1', title: '捷運的經費', units: ['s0', 's1'] },
    { id: 'p2', title: '誰說錯了', units: ['s2', 's3'] },
  ];
  app.resultsTab = 'stats';
  app.filter.low = false;
  target = document.createElement('div');
  document.body.append(target);
  c = mount(Results, { target, context: appContext(app) });
  flushSync();
});
afterEach(() => {
  if (c) unmount(c);
  c = null;
  target.remove();
});
const q = (s: string) => target.querySelector<HTMLElement>(s)!;
const all = (s: string) => [...target.querySelectorAll<HTMLElement>(s)];
const selected = () =>
  all('[role="tab"]')
    .filter((t) => t.getAttribute('aria-selected') === 'true')
    .map((t) => t.dataset.tab);

test('three tabs in order; the statistics show first and only the selected tab shows its content', () => {
  expect(all('[role="tab"]').map((t) => t.textContent!.replace(/\s+/g, ''))).toEqual(['統計', '單位', '討論點2']);
  expect(selected()).toEqual(['stats']);
  expect(q('[role="tabpanel"]').getAttribute('aria-labelledby')).toBe('rtab-stats');
  expect(q('#comp')).not.toBeNull();
  expect(q('#exchanges, #exchange-counts')).toBeNull(); // 沒有交鋒表
  expect(q('#sentence-section')).toBeNull();
  expect(q('#points-section')).toBeNull();
  expect(q('#low-notice')).toBeNull();
});

test('the units tab has the low-confidence notice and the unit list; the points tab has the points', () => {
  q('[data-tab="units"]').click();
  flushSync();
  expect(selected()).toEqual(['units']);
  expect(goto).toHaveBeenLastCalledWith('?step=analysis&tab=units', { replace: true, reset: false });
  expect(q('#low-notice').textContent).toContain('1 句');
  expect(q('#sentence-section')).not.toBeNull();
  expect(q('#comp')).toBeNull();
  q('[data-tab="points"]').click();
  flushSync();
  expect(selected()).toEqual(['points']);
  expect(goto).toHaveBeenLastCalledWith('?step=analysis&tab=points', { replace: true, reset: false });
  expect(q('#points-section')).not.toBeNull();
  expect(q('#sentence-section')).toBeNull();
  q('[data-tab="stats"]').click();
  flushSync();
  expect(goto).toHaveBeenLastCalledWith('?step=analysis', { replace: true, reset: false });
});

test('the arrow keys change the tab and move the focus; Home and End go to the ends', () => {
  const key = (k: string) => {
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    flushSync();
  };
  q('[data-tab="stats"]').focus();
  key('ArrowRight');
  expect(selected()).toEqual(['units']);
  expect(document.activeElement).toBe(q('[data-tab="units"]'));
  expect(q('[data-tab="units"]').tabIndex).toBe(0);
  expect(q('[data-tab="stats"]').tabIndex).toBe(-1);
  key('ArrowRight');
  key('ArrowRight');
  expect(selected()).toEqual(['stats']);
  key('ArrowLeft');
  expect(selected()).toEqual(['points']);
  key('Home');
  expect(selected()).toEqual(['stats']);
  key('End');
  expect(selected()).toEqual(['points']);
});

test('「只看這 N 句」 filters the unit list to the low-confidence units', async () => {
  q('[data-tab="units"]').click();
  flushSync();
  q('#only-low').click();
  await Promise.resolve();
  flushSync();
  expect(app.filter.low).toBe(true);
  expect(all('#sentence-list tbody tr[data-sentence]').map((r) => r.dataset.sentence)).toEqual(['s3']);
});

test('the tab in the address: a known value opens that tab, anything else is the statistics; no count without points', () => {
  expect(parseTab('points')).toBe('points');
  expect(parseTab('units')).toBe('units');
  expect(parseTab(null)).toBe('stats');
  expect(parseTab('x')).toBe('stats');
  app.resultsTab = 'points';
  flushSync();
  expect(selected()).toEqual(['points']);
  app.results.points = null;
  flushSync();
  expect(q('#points-count')).toBeNull();
  expect(q('#points-none')).not.toBeNull();
});
