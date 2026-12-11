// 探索頁的討論點（唯讀）：畫布上有兩區，一次只看得到一區：逐字稿，和選了的討論點的圖（和第 4 步一樣的圖）。
// 面板是全部討論點的清單；方塊上的按鈕到逐字稿，在逐字稿點討論點裡的單位回到圖。沒有任何修改的控制項。
// 用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { SECTION_LABELS } from '#lib/definition/label.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { default: ExplorePage } = await import('#lib/web/explore/components/ExplorePage.svelte');

// 林志明問（s0），陳美玲答兩句（s1、s2），林志明質疑第一句（s3），陳美玲再答（s4：回應 s3，也回應 s0，有兩個上層）。
// s5 是林志明的攻擊，s6 回應它。s7 是沒有人回答的問題（一開始不在討論點裡）。
// 討論點 p1：捷運的經費（s0…s4）；p2：誰說錯了（s5、s6）；p3：要不要道歉（s7）
const texts = [
  '請問捷運的錢從哪裡來？',
  '中央會補助。',
  '而且我們有預算。',
  '你沒有回答預算多少？',
  '預算是一百億。',
  '我的對手說錯了。',
  '我沒有說錯。',
  '最後，你要不要道歉？',
];
const speakers = ['c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c2', 'c1'];
const units: Sentence[] = texts.map((text, idx) => ({
  id: `s${idx}`,
  idx,
  speaker: speakers[idx],
  start: idx * 30,
  end: idx * 30 + 20,
  text,
  cue: idx,
}));
const lab = (): Label =>
  ({ function: 'acclaim', topic: 'policy', functionConfidence: 0.9, topicConfidence: 0.9 }) as unknown as Label;
const re = (...to: string[]): UnitLink => ({ replies: to.map((unit) => ({ unit, spans: [] })) });
const links: Record<string, UnitLink> = {
  s0: { asks: true },
  s1: re('s0'),
  s2: re('s0'),
  s3: re('s1'),
  s4: re('s3', 's0'),
  s5: {},
  s6: re('s5'),
  s7: { asks: true },
};

let puts: { edits?: Record<string, unknown> }[] = [];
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
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  puts = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: { method: string; body: string }) => {
      if (init?.method === 'PUT') puts.push(JSON.parse(init.body));
      return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
    }),
  );
  app.runId = 'r1';
  app.assignment.candidates = [
    { id: 'c1', number: 1, name: '林志明' },
    { id: 'c2', number: 2, name: '陳美玲' },
  ] as typeof app.assignment.candidates;
  app.assignment.sections = [{ from: 0, to: 4, kind: 'cross' }];
  app.config = { labels: { section: SECTION_LABELS } } as unknown as typeof app.config;
  app.results.sentences = units;
  app.results.labels.clear();
  for (const u of units) app.results.labels.set(u.id, lab());
  app.results.overrides.clear();
  app.results.edits.clear();
  app.results.links.clear();
  for (const [k, v] of Object.entries(links)) app.results.links.set(k, v);
  app.results.points = [
    { id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2', 's3', 's4'] },
    { id: 'p2', title: '誰說錯了', units: ['s5', 's6'] },
    { id: 'p3', title: '要不要道歉', units: ['s7'] },
  ];
  target = document.createElement('div');
  document.body.append(target);
  c = mount(ExplorePage, {
    target,
    context: appContext(app),
    props: { analysis: app.analysis, title: '測試', backHref: '/runs/r1?step=summary', backLabel: '回到政見摘要' },
  });
  flushSync();
  q('[data-mode="chains"]').click();
  flushSync();
});
afterEach(async () => {
  vi.useRealTimers();
  if (c) unmount(c);
  c = null;
  target.remove();
  await app.results.flushOverrides();
});

const q = (s: string) => target.querySelector<HTMLElement>(s)!;
const all = (s: string) => [...target.querySelectorAll<HTMLElement>(s)];
const click = (s: string) => {
  q(s).click();
  flushSync();
};
const unit = (id: string) => q(`.u[data-unit="${id}"]`);
const boxes = () => all('[data-point-unit]').map((b) => b.dataset.pointUnit);
const section = () => q('#explore').dataset.section;
const point = () => q('#ex-graph')?.dataset.point ?? null;
const current = () => all('[data-chain-row][aria-current="true"]').map((r) => r.dataset.chainRow);
const esc = () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
};
// 在逐字稿點一個單位：等一下才移到圖（連點兩下不移）
const clickUnit = (id: string) => {
  unit(id).click();
  flushSync();
  vi.advanceTimersByTime(250);
  flushSync();
};

test('the tab opens the graph of the first point; the panel lists all points and the transcript is hidden', () => {
  expect(q('[data-mode="chains"]').textContent).toBe('討論點');
  // 第一個討論點選了：畫布看得到的是圖，逐字稿藏著（也點不到）
  expect([section(), point(), current()]).toEqual(['graph', 'p1', ['p1']]);
  expect(q('#ex-transcript').classList.contains('off')).toBe(true);
  expect(q('#ex-transcript').inert).toBe(true);
  expect(q('#ex-graph').classList.contains('off')).toBe(false);
  expect(q('#ex-graph').inert).toBe(false);
  // 圖：一個單位一個方塊（全文），一個回應一條線；每個方塊有「在逐字稿看」的圖示按鈕
  expect(boxes()).toEqual(['s0', 's1', 's2', 's3', 's4']);
  expect(q('[data-point-unit="s0"] .tg-text').textContent).toBe('請問捷運的錢從哪裡來？');
  expect(all('#ex-graph .tg-hit').length).toBeGreaterThan(0);
  expect(all('[data-locate]').map((b) => b.dataset.locate)).toEqual(boxes());
  expect(q('[data-locate="s0"]').getAttribute('aria-label')).toBe('在逐字稿看');
  expect(q('[data-locate="s0"]').textContent!.trim()).toBe('');
  // 面板：全部討論點的清單（第幾個、標題、幾段），最上面一列是標題；沒有 ‹ ›、第幾個、樹、交鋒表
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['p1', 'p2', 'p3']);
  expect(q('[data-chain-row="p1"] .tx').textContent).toBe('捷運的經費');
  expect(q('[data-chain-row="p1"]').textContent).toContain('5 段');
  expect(q('#chain-name').textContent).toBe('捷運的經費');
  expect(
    q(
      '#chain-prev, #chain-next, #chain-count, #chain-scope, [data-tree-row], [data-chain-unit], #exchange-counts, .ep-exchanges',
    ),
  ).toBeNull();
  // 逐字稿上沒有討論點的連線
  expect(all('.ex-lines .hit')).toHaveLength(0);
  // 沒有任何回答判斷
  expect(q('[data-verdict-key], .vd-sum, .vd-ico, .vd-chip, #verdict-legend')).toBeNull();

  click('[data-chain-row="p2"]');
  expect([section(), point(), current()]).toEqual(['graph', 'p2', ['p2']]);
  expect(boxes()).toEqual(['s5', 's6']);
  expect(q('#chain-name').textContent).toBe('誰說錯了');
  expect(all('[data-chain-row]')).toHaveLength(3); // 清單一直在
  // 只有一個單位的討論點（沒有人回答的問題）
  click('[data-chain-row="p3"]');
  expect(boxes()).toEqual(['s7']);
});

test('the button of a box goes to the unit in the transcript; a click on a unit of a point goes back to its box', () => {
  vi.useFakeTimers();
  click('[data-locate="s3"]');
  // 逐字稿：那個單位是焦點，模式還是討論點，這個討論點的單位還標著；圖藏起來
  expect(section()).toBe('article');
  expect(q('[data-mode="chains"]').getAttribute('aria-selected')).toBe('true');
  expect(unit('s3').classList.contains('focus')).toBe(true);
  expect(all('.u.lit').map((u) => u.dataset.unit)).toEqual(['s0', 's1', 's2', 's3', 's4']);
  expect(q('#ex-graph').classList.contains('off')).toBe(true);
  expect(q('#ex-graph').inert).toBe(true);
  expect(q('#ex-transcript').classList.contains('off')).toBe(false);
  expect(current()).toEqual(['p1']);
  // 沒有另外的「回到圖」的控制項
  expect(q('#back-to-graph, [data-back-graph]')).toBeNull();

  // 點這個討論點裡的另一個單位：等一下之後回到圖，那個方塊標出來
  unit('s4').click();
  flushSync();
  expect(section()).toBe('article');
  vi.advanceTimersByTime(250);
  flushSync();
  expect([section(), point()]).toEqual(['graph', 'p1']);
  expect(all('.tg-node.arrived').map((b) => b.dataset.pointUnit)).toEqual(['s4']);

  // 別的討論點的單位：選那個討論點
  click('[data-locate="s0"]');
  clickUnit('s6');
  expect([section(), point(), current()]).toEqual(['graph', 'p2', ['p2']]);
  expect(all('.tg-node.arrived').map((b) => b.dataset.pointUnit)).toEqual(['s6']);
});

test('a unit in no point is only focused; a double click does not go to the graph', () => {
  vi.useFakeTimers();
  app.results.points = app.results.points!.map((p) => ({ ...p, units: p.units.filter((u) => u !== 's6') }));
  flushSync();
  click('[data-locate="s1"]');
  clickUnit('s6');
  expect([section(), point()]).toEqual(['article', 'p1']);
  expect(unit('s6').classList.contains('focus')).toBe(true);
  // 連點兩下（從這一句播影片）：不移到圖
  unit('s2').click();
  unit('s2').click();
  unit('s2').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  flushSync();
  vi.advanceTimersByTime(600);
  flushSync();
  expect(section()).toBe('article');
});

test('Escape keeps the point; leaving the tab removes the graph and coming back shows the same point', () => {
  click('[data-chain-row="p2"]');
  esc();
  expect([section(), point(), current()]).toEqual(['graph', 'p2', ['p2']]);
  click('[data-mode="attacks"]');
  expect(q('#ex-graph')).toBeNull();
  expect(section()).toBe('article');
  expect(q('#ex-transcript').classList.contains('off')).toBe(false);
  expect(all('.u.lit')).toHaveLength(0);
  click('[data-mode="chains"]');
  expect([section(), point(), current()]).toEqual(['graph', 'p2', ['p2']]);
});

test('a reference to another point selects it and marks the unit', () => {
  // s6（p2）也回應 s3（p1 裡的話）：p2 的方塊有「回頭提：捷運的經費」
  app.results.links.set('s6', re('s5', 's3'));
  flushSync();
  click('[data-chain-row="p2"]');
  const ref = q('[data-ref-point="p1"]');
  expect(ref.textContent).toContain('回頭提：捷運的經費');
  ref.click();
  flushSync();
  expect([section(), point(), current()]).toEqual(['graph', 'p1', ['p1']]);
  expect(all('.tg-node.arrived').map((b) => b.dataset.pointUnit)).toEqual(['s3']);
});

test('the page is read-only: no control or link that changes a link or a point, and nothing is saved', async () => {
  click('[data-chain-row="p1"]');
  click('[data-locate="s3"]');
  expect(
    all(
      '#explore select, [data-unlink], [data-restore], [data-point-picker], #chain-edit-hint, #chain-undo, .edit-mark, #chain-body a',
    ),
  ).toHaveLength(0);
  await app.results.flushOverrides();
  expect(puts).toHaveLength(0);
});

test('units of a point get a mark on the canvas only in the points mode', () => {
  expect(all('.u.chain').map((u) => u.dataset.unit)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7']);
  click('[data-mode="attacks"]');
  expect(all('.u.chain')).toHaveLength(0);
});

test('an analysis with no points says so and shows the transcript', () => {
  app.results.points = null;
  flushSync();
  expect(q('#chains-none').textContent).toContain('沒有整理討論點');
  expect(all('.u.chain')).toHaveLength(0);
  expect(q('#ex-graph')).toBeNull();
  expect(section()).toBe('article');
});

test('a tap on a box (touch) shows the replied-to units in the panel until a tap on empty canvas; a folded panel stays folded and shows them when it opens', () => {
  const touchTap = (el: Element) => {
    el.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'touch' }));
    el.dispatchEvent(new Event('pointerleave'));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    flushSync();
  };
  const repliedIds = () => all('#explore-panel [data-replied-unit]').map((r) => r.dataset.repliedUnit);
  // s3（林志明）回應 s1：手指離開之後還在
  touchTap(q('[data-point-unit="s3"]'));
  expect(repliedIds()).toEqual(['s1']);
  expect(q('#chain-list').hidden).toBe(true);
  expect(q('[data-point-unit="s3"]').classList.contains('picked')).toBe(true);
  // 點畫布空白的地方：取消，清單回來
  q('.ex-viewport').click();
  flushSync();
  expect(repliedIds()).toEqual([]);
  expect(q('#chain-list').hidden).toBe(false);
  // 面板收起來時點：不會自己展開；展開之後看得到「回應的是」
  click('#panel-fold');
  touchTap(q('[data-point-unit="s3"]'));
  expect(q('#panel-fold').getAttribute('aria-expanded')).toBe('false');
  expect(q('#chain-body')).toBeNull();
  click('#panel-fold');
  expect(repliedIds()).toEqual(['s1']);
  // 方塊的按鈕到逐字稿：選了的也取消
  click('[data-locate="s3"]');
  expect(repliedIds()).toEqual([]);
  expect(q('.tg-node.picked')).toBeNull();
});
