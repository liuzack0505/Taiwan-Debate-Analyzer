// 探索頁的 ‹ ›：沒有點單位時在全部討論點之間換；點了畫布上的單位，只看這個單位的討論點（一個單位只在一個討論點，所以沒有 ‹ ›）。
// 用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence } from '../../src/lib/shared/types.ts';
import { ANSWERED_LABELS, NON_REPLY_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: ExplorePage } = await import('../../src/lib/components/explore/ExplorePage.svelte');

// 交叉詰問一回合：林志明問（s0），陳美玲答兩句（s1、s2），林志明質疑（s3），陳美玲再答（s4）。s5、s6 是另一件事（攻擊和回應）。s7 是沒有人回答的問題。
// 討論點 p1：捷運的經費（s0…s4）；p2：誰說錯了（s5、s6）；p3：要不要道歉（s7）
const texts = ['請問捷運的錢從哪裡來？', '中央會補助。', '而且我們有預算。', '你沒有回答預算多少？', '預算是一百億。', '我的對手說錯了。', '我沒有說錯。', '最後，你要不要道歉？'];
const speakers = ['c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c2', 'c1'];
const units: Sentence[] = texts.map((text, idx) => ({ id: `s${idx}`, idx, speaker: speakers[idx], start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
const lab = (): Label => ({ function: 'acclaim', topic: 'policy', functionConfidence: 0.9, topicConfidence: 0.9 }) as unknown as Label;

let puts: { edits?: Record<string, unknown> }[] = [];
let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  puts = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { method: string; body: string }) => {
    if (init?.method === 'PUT') puts.push(JSON.parse(init.body));
    return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  app.runId = 'r1';
  app.candidates = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }] as typeof app.candidates;
  app.sections = [{ from: 0, to: 4, kind: 'cross' }];
  app.config = { labels: { answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, section: SECTION_LABELS } } as unknown as typeof app.config;
  app.sentences = units;
  app.labels.clear();
  for (const u of units) app.labels.set(u.id, lab());
  app.overrides.clear();
  app.edits.clear();
  app.links.clear();
  app.links.set('s0', { asks: true });
  for (const [k, to] of Object.entries({ s1: 's0', s2: 's0', s3: 's1', s4: 's3', s6: 's5' })) app.links.set(k, { replies: [{ unit: to, spans: [] }] });
  app.links.set('s5', {});
  app.links.set('s7', { asks: true });
  app.points = [{ id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2', 's3', 's4'] }, { id: 'p2', title: '誰說錯了', units: ['s5', 's6'] }, { id: 'p3', title: '要不要道歉', units: ['s7'] }];
  app.judgments.clear();
  app.judgments.set('s0:c2', { answered: 'none', nonReply: 'political_point' });
  target = document.createElement('div');
  document.body.append(target);
  c = mount(ExplorePage, { target, props: { source: app.exploreSource, title: '測試', backHref: '/runs/r1?step=summary', backLabel: '回到政見摘要' } });
  flushSync();
  q('[data-mode="chains"]').click();
  flushSync();
});
afterEach(async () => {
  if (c) unmount(c);
  c = null;
  target.remove();
  await app.flushOverrides();
});

const q = (s: string) => target.querySelector<HTMLElement>(s)!;
const all = (s: string) => [...target.querySelectorAll<HTMLElement>(s)];
const click = (s: string) => {
  q(s).click();
  flushSync();
};
const treeIds = () => all('[data-tree-row]').map((r) => r.dataset.treeRow);

const unit = (id: string) => q(`.u[data-unit="${id}"]`);
const count = () => q('#chain-count')?.textContent ?? null;
const shown = () => q('#chain-current')?.dataset.chain ?? null;
const esc = () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
};

test('no unit chosen: the arrows go around all points and the statistics', () => {
  expect(count()).toBe('3 個');
  click('#chain-next');
  expect([shown(), count()]).toEqual(['p1', '1 / 3']);
  expect(q('#chain-scope')).toBeNull();
  click('#chain-next');
  click('#chain-next');
  expect([shown(), count()]).toEqual(['p3', '3 / 3']);
  click('#chain-next');
  expect([shown(), count()]).toEqual([null, '3 個']);
  click('#chain-prev');
  expect([shown(), count()]).toEqual(['p3', '3 / 3']);
});

test('the selected point stays when the clicked unit is in it; otherwise the point of the unit is selected', () => {
  click('#chain-next');
  click('#chain-next');
  click('#chain-next');
  expect(shown()).toBe('p3');
  unit('s7').click(); // s7 在 p3：p3 留著
  flushSync();
  expect([shown(), count()]).toEqual(['p3', null]);
  expect(unit('s7').classList.contains('focus')).toBe(true);
  unit('s4').click(); // s4 在 p1
  flushSync();
  expect([shown(), count()]).toEqual(['p1', null]);
  expect(q('#chain-name').textContent).toBe('捷運的經費');
});

test('a unit in one point: the title with no arrows; Escape goes back to all points', () => {
  unit('s5').click();
  flushSync();
  expect(q('#chain-scope').textContent).toBe('這個單位的討論點');
  expect(shown()).toBe('p2');
  expect(count()).toBeNull();
  expect(q('#chain-prev')).toBeNull();
  expect(q('#chain-next')).toBeNull();
  esc();
  expect([shown(), count()]).toEqual([null, '3 個']);
  expect(all('[data-chain-row]')).toHaveLength(3);
  click('#chain-next');
  expect([shown(), count()]).toEqual(['p1', '1 / 3']);
});

test('a row of the unit list in the panel does not change the set; a change of tab drops the chosen unit', () => {
  unit('s2').click();
  flushSync();
  click('[data-chain-unit="s4"]'); // 面板清單裡的 s4：只是移過去看
  expect([shown(), count()]).toEqual(['p1', null]);
  expect(q('#chain-scope').textContent).toBe('這個單位的討論點');
  click('[data-mode="attacks"]');
  click('[data-mode="chains"]');
  expect([shown(), count()]).toEqual([null, '3 個']);
});

test('a click on a unit that is in no point clears the selection', () => {
  app.points = app.points!.map((p) => ({ ...p, units: p.units.filter((u) => u !== 's6') }));
  flushSync();
  unit('s2').click();
  flushSync();
  expect(shown()).toBe('p1');
  unit('s6').click();
  flushSync();
  expect([shown(), count()]).toEqual([null, '3 個']);
});
