import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence, UnitLink } from '#lib/definition/type/unit.ts';
import { SECTION_LABELS } from '#lib/definition/label.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
const app = new AppState();
const { default: PointsTab } = await import('#lib/web/workspace/analysis/components/PointsTab.svelte');

const texts = [
  '請問兩位捷運怎麼蓋？',
  '請問捷運的錢從哪裡來？預算又是多少？',
  '中央會補助。',
  '而且我們有預算，你才說錯了。',
  '你沒有回答預算多少？',
  '預算是一百億。',
  '先說一件事。',
  '我的對手說錯了。',
  '我沒有說錯。',
  '謝謝大家今天的收看。',
];
const speakers = ['mod', 'c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c1', 'c2', 'c1'];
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
const re = (unit: string, ...spans: [number, number][]) => ({ unit, spans });
const links: Record<string, UnitLink> = {
  s0: { asks: true },
  s1: { asks: true },
  s2: { replies: [re('s1', [0, 11])] },
  s3: { replies: [re('s1')] },
  s4: { asks: true, replies: [re('s2')] },
  s5: { replies: [re('s4'), re('s1', [11, 18])] },
  s6: { setup: 's7' },
  s7: {},
  s8: { replies: [re('s7')] },
  s9: {},
};

let puts: { edits?: Record<string, { answered?: string }> }[] = [];
let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
const seek = vi.fn();
const redo = vi.fn();

beforeAll(() =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  ),
);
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
  app.assignment.sections = [{ from: 0, to: 5, kind: 'cross' }];
  app.config = { labels: { section: SECTION_LABELS } } as unknown as typeof app.config;
  app.results.sentences = units;
  app.results.labels.clear();
  for (const u of units) if (u.speaker !== 'mod') app.results.labels.set(u.id, lab());
  app.results.overrides.clear();
  app.results.edits.clear();
  app.results.links.clear();
  for (const [k, v] of Object.entries(links)) app.results.links.set(k, v);
  app.results.points = [
    { id: 'p1', title: '捷運怎麼蓋', units: ['s0'] },
    { id: 'p2', title: '捷運的經費', units: ['s1', 's2', 's3', 's4', 's5'] },
    { id: 'p3', title: '誰說錯了', units: ['s6', 's7', 's8'] },
  ];
  app.seek = seek as never;
  seek.mockClear();
  redo.mockClear();
  target = document.createElement('div');
  document.body.append(target);
  c = mount(PointsTab, {
    target,
    context: appContext(app),
    props: { analysis: app.analysis, onSeek: (t: number) => app.seek(t), onRedo: redo },
  });
  flushSync();
});
afterEach(async () => {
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
const rowIds = () => all('#track-graph [data-point-unit]').map((r) => r.dataset.pointUnit);
const node = (id: string) => q(`#track-graph [data-point-unit="${id}"]`);
const line = (key: string) => target.querySelector<SVGPathElement>(`#track-graph path.tg-hit[data-edge="${key}"]`)!;
// pointerenter、focus 不會往上傳：直接送到那個元素
const fire = (el: Element, type: string) => {
  el.dispatchEvent(new Event(type));
  flushSync();
};
const pick = (el: Element) => {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  flushSync();
};
const enter = (el: Element, key = 'Enter') => {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  flushSync();
};
const esc = () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
};
const marked = () =>
  all('#track-graph mark[data-answered-span]').map((m) => [
    m.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit,
    m.textContent,
  ]);
const dimmed = () => all('#track-graph [data-point-unit].dim').map((r) => r.dataset.pointUnit);
const px = (el: HTMLElement, k: 'left' | 'top') => parseFloat(el.style[k]);
const NO_VERDICT =
  '[data-edge-tag], [data-verdict], [data-verdict-key], .vd-ico, .vd-chip, .vd-sum, .reaction, .tg-foot, #verdict-legend';
function load(
  spec: [string, string][],
  ln: Record<string, UnitLink>,
  points: { id: string; title: string; units: string[] }[],
) {
  app.results.sentences = spec.map(([speaker, text], idx) => ({
    id: `s${idx}`,
    idx,
    speaker,
    start: idx * 30,
    end: idx * 30 + 20,
    text,
    cue: idx,
  }));
  app.results.links.clear();
  for (const [k, v] of Object.entries(ln)) app.results.links.set(k, v);
  app.results.points = points;
  flushSync();
}
test('the list has every point with its number, title and size, and no verdict; the first point is selected', () => {
  expect(all('[data-point-row]').map((r) => r.dataset.pointRow)).toEqual(['p1', 'p2', 'p3']);
  expect(q('[data-point-row="p2"]').textContent).toContain('捷運的經費');
  expect(q('[data-point-row="p2"]').textContent).toContain('5 段');
  expect(q('[data-point-row="p2"]').getAttribute('aria-label')).toBe('第 2 個討論點：捷運的經費，5 段');
  expect(q('[data-point-row="p1"]').getAttribute('aria-current')).toBe('true');
  expect(q('#point-title').textContent).toBe('捷運怎麼蓋');
  expect(q('#track-graph').dataset.track).toBe('p1');
  expect(rowIds()).toEqual(['s0']);
  expect(all('#track-graph path').filter((p) => !p.closest('marker')).length).toBe(0);
  expect(q('#points-hint').textContent).toBe(
    '每個討論點是一件被爭論的事：誰提出來、對方怎麼回、後來怎麼追問。一個方塊是一段話，一條線是一個回應；點一條線或一個方塊，被回應的那幾句會標出來。',
  );
  expect(target.querySelector(NO_VERDICT)).toBeNull();
});

test('the selected point is a graph: a node for each unit with its speaker, time and whole text, and no tag; the time plays the video', () => {
  click('[data-point-row="p2"]');
  expect(q('[data-point-row="p2"]').getAttribute('aria-current')).toBe('true');
  expect(q('#track-graph').dataset.track).toBe('p2');
  expect(rowIds()).toEqual(['s1', 's2', 's3', 's4', 's5']);
  expect(all('#track-graph [data-point-unit]').map((r) => r.tagName)).toEqual(Array(5).fill('ARTICLE'));
  expect(all('#track-graph [data-point-unit]').map((r) => r.dataset.layer)).toEqual(['0', '1', '1', '2', '3']);
  expect(q('#track-graph .role')).toBeNull();
  expect(target.querySelector(NO_VERDICT)).toBeNull();
  expect(target.querySelector('#point-tree, [data-depth]')).toBeNull();
  const row = node('s3');
  expect(row.textContent).toContain('陳美玲');
  expect(row.querySelector('.tg-text')!.textContent).toBe('而且我們有預算，你才說錯了。');
  (row.querySelector('.ts') as HTMLElement).click();
  expect(seek).toHaveBeenCalledWith(90);
});

test('units of one turn that reply to the same unit are one stack below it, top to bottom, with one line for all of them', () => {
  click('[data-point-row="p2"]');
  const [top, a, b] = ['s1', 's2', 's3'].map(node);
  expect([top, a, b].map((n) => n.dataset.stackOf)).toEqual(['s1', 's2', 's2']);
  expect([a.dataset.layer, b.dataset.layer]).toEqual(['1', '1']);
  expect(px(a, 'left')).toBe(px(b, 'left'));
  expect(px(b, 'top')).toBeGreaterThan(px(a, 'top'));
  expect(px(a, 'top')).toBeGreaterThan(px(top, 'top'));
  expect(all('#track-graph .tg-stack').map((x) => x.dataset.stack)).toEqual(['s2']);
  expect([px(q('.tg-stack'), 'left'), px(q('.tg-stack'), 'top')]).toEqual([px(a, 'left') - 6, px(a, 'top') - 6]);
  expect(line('s2>s1')).not.toBeNull();
  expect(line('s3>s1')).toBeNull();
  expect(line('s2>s1').dataset.spans).toBe('1');
  expect(line('s2>s1').getAttribute('aria-label')).toBe('陳美玲回應林志明的 1 句話');
  expect(line('s4>s2').getAttribute('aria-label')).toBe('林志明回應陳美玲');
});

test('units of different turns that reply to one unit are side by side one layer below it, each with its own line', () => {
  app.results.links.set('s5', { replies: [re('s1', [11, 18])] });
  flushSync();
  click('[data-point-row="p2"]');
  const [top, a, b] = ['s1', 's2', 's5'].map(node);
  expect([a.dataset.stackOf, b.dataset.stackOf]).toEqual(['s2', 's5']);
  expect([a.dataset.layer, b.dataset.layer]).toEqual(['1', '1']);
  expect(px(a, 'top')).toBe(px(b, 'top'));
  expect(px(a, 'top')).toBeGreaterThan(px(top, 'top'));
  expect(Math.abs(px(b, 'left') - px(a, 'left'))).toBeGreaterThanOrEqual(340); // 不重疊：一個方塊寬 340
  expect(line('s2>s1').getAttribute('d')).not.toBe(line('s5>s1').getAttribute('d'));
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s2>s1', 's4>s2', 's5>s1']);
});

test('a unit that replies to two units is one node with a line to each of them, below the lower one', () => {
  click('[data-point-row="p2"]');
  expect(all('#track-graph path.tg-hit').map((p) => [p.dataset.edge, p.dataset.spans])).toEqual([
    ['s2>s1', '1'],
    ['s4>s2', '0'],
    ['s5>s4', '0'],
    ['s5>s1', '1'],
  ]);
  expect(all('#track-graph [data-point-unit="s5"]').length).toBe(1);
  expect(node('s5').dataset.layer).toBe('3');
  expect(px(node('s5'), 'top')).toBeGreaterThan(px(node('s4'), 'top'));
  expect(all('#track-graph [data-edge-tag]')).toEqual([]);
  pick(node('s5'));
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  expect(dimmed()).toEqual(['s2', 's3']);
  expect(all('#track-graph path.tg-line.on').length).toBe(2);
  esc();
  expect([marked(), dimmed()]).toEqual([[], []]);
});

test('clicking a line, or Enter on a focused line, marks the answered sentences in the upper node and dims the nodes that are not on it', () => {
  click('[data-point-row="p2"]');
  expect([marked(), dimmed()]).toEqual([[], []]);
  pick(line('s2>s1'));
  expect(marked()).toEqual([['s1', '請問捷運的錢從哪裡來？']]);
  expect(node('s1').querySelector('.tg-text')!.textContent).toBe(texts[1]);
  expect(dimmed()).toEqual(['s4', 's5']);
  expect(all('#track-graph path.tg-line.on').length).toBe(1);
  esc();
  expect([marked(), dimmed()]).toEqual([[], []]);
  pick(node('s3'));
  expect(marked()).toEqual([]);
  expect(dimmed()).toEqual(['s2', 's4', 's5']);
  expect(all('#track-graph path.tg-line.on').length).toBe(1);
  esc();
  pick(line('s5>s1'));
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  expect(dimmed()).toEqual(['s2', 's3', 's4']);
  esc();
  pick(line('s4>s2'));
  expect(marked()).toEqual([]);
  expect(dimmed()).toEqual(['s1', 's3', 's5']);
  esc();
  expect(line('s5>s1').getAttribute('tabindex')).toBe('0');
  line('s5>s1').focus();
  flushSync();
  expect(marked()).toEqual([]);
  enter(line('s5>s1'));
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  line('s5>s1').blur();
  esc();
  expect([marked(), dimmed()]).toEqual([[], []]);
});

test('a lead-in of the same turn is in one stack with its unit, above it, with no line between them', () => {
  click('[data-point-row="p3"]');
  expect(rowIds()).toEqual(['s6', 's7', 's8']);
  expect(all('#track-graph [data-point-unit]').map((r) => [r.dataset.layer, r.dataset.stackOf])).toEqual([
    ['0', 's6'],
    ['0', 's6'],
    ['1', 's8'],
  ]);
  expect(all('#track-graph .tg-stack').map((x) => x.dataset.stack)).toEqual(['s6']);
  const lines = all('#track-graph path.tg-line');
  expect(lines.length).toBe(1);
  expect(lines.filter((l) => l.classList.contains('setup')).length).toBe(0);
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s8>s6']);
  expect(line('s8>s6').getAttribute('aria-label')).toBe('陳美玲回應林志明');
  expect(px(node('s6'), 'top')).toBeLessThan(px(node('s7'), 'top'));
  expect(px(node('s6'), 'left')).toBe(px(node('s7'), 'left'));
  expect(px(node('s8'), 'top')).toBeGreaterThan(px(node('s7'), 'top'));
  pick(line('s8>s6'));
  expect(dimmed()).toEqual(['s6']);
});

test('a lead-in that is not in the stack of its unit is a node above it, joined by a dashed line that is not a reply line', () => {
  app.results.links.set('s6', { setup: 's7', replies: [re('s5')] });
  app.results.points = [{ id: 'p1', title: '誰說錯了', units: ['s5', 's6', 's7', 's8'] }];
  flushSync();
  expect(
    all('#track-graph [data-point-unit]').map((r) => [r.dataset.pointUnit, r.dataset.layer, r.dataset.stackOf]),
  ).toEqual([
    ['s5', '0', 's5'],
    ['s6', '1', 's6'],
    ['s7', '2', 's7'],
    ['s8', '3', 's8'],
  ]);
  expect(all('#track-graph .tg-stack')).toEqual([]);
  const lines = all('#track-graph path.tg-line');
  expect(lines.length).toBe(3);
  expect(lines.map((l) => l.classList.contains('setup'))).toEqual([false, false, true]);
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s6>s5', 's8>s7']);
  expect(px(node('s6'), 'top')).toBeLessThan(px(node('s7'), 'top'));
  expect(px(node('s6'), 'left')).toBe(px(node('s7'), 'left'));
  pick(line('s8>s7'));
  expect(dimmed()).toEqual(['s5', 's6']);
});

test('a line between two stacks stands for all the replies between them and has no tag', () => {
  load(
    [
      ['c1', '捷運的錢從哪裡來？'],
      ['c1', '預算又是多少？'],
      ['c2', '中央會補助，預算是一百億。'],
    ],
    { s0: { asks: true }, s1: { asks: true }, s2: { replies: [re('s0', [0, 5]), re('s1', [0, 3], [3, 7])] } },
    [{ id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2'] }],
  );
  expect(
    all('#track-graph [data-point-unit]').map((r) => [r.dataset.pointUnit, r.dataset.stackOf, r.dataset.layer]),
  ).toEqual([
    ['s0', 's0', '0'],
    ['s1', 's0', '0'],
    ['s2', 's2', '1'],
  ]);
  expect(all('#track-graph path.tg-hit').map((p) => [p.dataset.edge, p.dataset.spans])).toEqual([['s2>s0', '3']]);
  expect(line('s2>s0').getAttribute('aria-label')).toBe('陳美玲回應林志明的 3 句話');
  expect(target.querySelector(NO_VERDICT)).toBeNull();
  pick(line('s2>s0'));
  expect(marked()).toEqual([
    ['s0', '捷運的錢從'],
    ['s1', '預算又是多少？'],
  ]);
  expect(dimmed()).toEqual([]);
});

const LEAD = '這是一段很長的開場白，'.repeat(6); // 66 個字
test('a unit of more than 62 characters shows three lines with a 全文 button that opens and closes it; a shorter unit has no button', () => {
  load(
    [
      ['c1', `${LEAD}請問預算多少？`],
      ['c2', '一'.repeat(62)],
      ['c2', '二'.repeat(63)],
    ],
    { s0: { asks: true }, s1: { replies: [re('s0')] }, s2: { replies: [re('s0')] } },
    [{ id: 'p1', title: '預算', units: ['s0', 's1', 's2'] }],
  );
  expect(
    all('#track-graph [data-more]').map((b) => [
      b.dataset.more,
      b.tagName,
      b.textContent,
      b.getAttribute('aria-expanded'),
    ]),
  ).toEqual([
    ['s0', 'BUTTON', '全文', 'false'],
    ['s2', 'BUTTON', '全文', 'false'],
  ]);
  expect(
    all('#track-graph p.tg-text.clamp').map((x) => x.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit),
  ).toEqual(['s0', 's2']);
  expect(node('s1').querySelector('.tg-more')).toBeNull(); // 剛好 62 個字：不收
  const text = (id: string) => node(id).querySelector('.tg-text')!;
  expect(text('s0').textContent).toBe(`${LEAD}請問預算多少？`); // 收著的時候文字還是全部（用三行的樣式截）
  click('[data-more="s0"]');
  expect([
    text('s0').classList.contains('clamp'),
    q('[data-more="s0"]').textContent,
    q('[data-more="s0"]').getAttribute('aria-expanded'),
  ]).toEqual([false, '收起', 'true']);
  expect(text('s2').classList.contains('clamp')).toBe(true);
  click('[data-more="s0"]');
  expect([
    text('s0').classList.contains('clamp'),
    q('[data-more="s0"]').textContent,
    q('[data-more="s0"]').getAttribute('aria-expanded'),
  ]).toEqual([true, '全文', 'false']);
});

test('a collapsed unit keeps its first words when a sentence far down is marked; opened, it shows the marks', () => {
  const full = `${LEAD}請問預算多少？錢從哪裡來？`;
  load(
    [
      ['c1', full],
      ['c2', '預算是一百億。'],
      ['c1', '那錢呢？'],
      ['c2', '中央會補助。'],
    ],
    {
      s0: { asks: true },
      s1: { replies: [re('s0', [66, 73])] },
      s2: { replies: [re('s1')] },
      s3: { replies: [re('s0', [73, 79])] },
    },
    [{ id: 'p1', title: '預算', units: ['s0', 's1', 's2', 's3'] }],
  );
  const text = () => node('s0').querySelector('.tg-text')!.textContent;
  expect(text()).toBe(full);
  pick(line('s1>s0'));
  expect(text()).toBe(full);
  expect(node('s0').querySelector('.tg-text')!.classList.contains('clamp')).toBe(true);
  expect(marked()).toEqual([['s0', '請問預算多少？']]);
  expect(q('#replied-units .ru-text').textContent).toBe(full);
  expect(all('#replied-units mark').map((m) => m.textContent)).toEqual(['請問預算多少？']);
  esc();
  click('[data-more="s0"]');
  pick(line('s3>s0'));
  expect(text()).toBe(full);
  expect(marked()).toEqual([['s0', '錢從哪裡來？']]);
});

const repliedIds = () => all('#replied-units [data-replied-unit]').map((r) => r.dataset.repliedUnit);
const listShown = () => !q('#point-list').hidden;

test('the list column shows the replied-to units of a clicked box or line until the selection ends; the pointer alone changes nothing', () => {
  click('[data-point-row="p2"]');
  expect(target.querySelector('#replied-units')).toBeNull();
  expect(listShown()).toBe(true);
  fire(node('s5'), 'pointerenter');
  fire(line('s2>s1'), 'pointerenter');
  expect(target.querySelector('#replied-units')).toBeNull();
  expect(marked()).toEqual([]);
  fire(node('s5'), 'pointerleave');
  fire(line('s2>s1'), 'pointerleave');
  pick(line('s2>s1'));
  expect(q('#replied-units .ru-h').textContent).toBe('回應的是');
  expect(repliedIds()).toEqual(['s1']);
  expect(q('[data-replied-unit="s1"] .ru-who').textContent).toBe('林志明0:30');
  expect(q('[data-replied-unit="s1"] .ru-text').textContent).toBe(texts[1]);
  expect(all('#replied-units mark').map((m) => m.textContent)).toEqual(['請問捷運的錢從哪裡來？']);
  expect(listShown()).toBe(false);
  expect(target.querySelectorAll('#replied-units button, #replied-units a').length).toBe(0);
  expect(all('[data-point-row]').length).toBe(3);
  esc();
  expect(target.querySelector('#replied-units')).toBeNull();
  expect(listShown()).toBe(true);
  pick(node('s5'));
  expect(repliedIds()).toEqual(['s1', 's4']);
  expect(all('[data-replied-unit="s1"] mark').map((m) => m.textContent)).toEqual(['預算又是多少？']);
  expect(q('[data-replied-unit="s4"] .ru-text').textContent).toBe(texts[4]);
  expect(all('[data-replied-unit="s4"] mark')).toEqual([]);
  esc();
  expect(listShown()).toBe(true);
  enter(line('s5>s1'), ' ');
  expect(repliedIds()).toEqual(['s1']);
  esc();
  expect(listShown()).toBe(true);
  pick(node('s1'));
  expect(target.querySelector('#replied-units')).toBeNull();
  expect(listShown()).toBe(true);
  esc();
});

test('a tap or a mouse click selects a box or a line: the marks and the list column stay after the finger or the pointer leaves; a second tap, empty space or Escape ends it; a button does not select', () => {
  click('[data-point-row="p2"]');
  const touchTap = (el: Element, at: Element = el) => {
    el.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'touch' }));
    el.dispatchEvent(new Event('pointerleave'));
    at.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    flushSync();
  };
  touchTap(node('s5'));
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  expect(repliedIds()).toEqual(['s1', 's4']);
  expect(listShown()).toBe(false);
  expect(node('s5').classList.contains('picked')).toBe(true);
  touchTap(node('s5'));
  expect(marked()).toEqual([]);
  expect(target.querySelector('#replied-units')).toBeNull();
  expect(listShown()).toBe(true);
  touchTap(node('s5'));
  touchTap(node('s2'));
  expect(repliedIds()).toEqual(['s1']);
  touchTap(node('s4'), node('s4').querySelector('button')!);
  expect(repliedIds()).toEqual(['s1']);
  expect(node('s2').classList.contains('picked')).toBe(true);
  const line = q('#track-graph path.tg-hit[data-edge="s5>s4"]');
  touchTap(line);
  expect(repliedIds()).toEqual(['s4']);
  q('#track-graph .tg').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  flushSync();
  expect(target.querySelector('#replied-units')).toBeNull();
  touchTap(node('s5'));
  expect(repliedIds()).toEqual(['s1', 's4']);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  expect(target.querySelector('#replied-units')).toBeNull();
  pick(node('s5'));
  fire(node('s5'), 'pointerleave');
  expect(repliedIds()).toEqual(['s1', 's4']);
  pick(q('#replied-units'));
  expect(repliedIds()).toEqual(['s1', 's4']);
  pick(q('#points-hint'));
  expect(target.querySelector('#replied-units')).toBeNull();
  expect(marked()).toEqual([]);
  expect(target.querySelector('#replied-strip, .tg-ctx')).toBeNull();
  touchTap(node('s5'));
  click('[data-point-row="p3"]');
  expect(target.querySelector('#replied-units')).toBeNull();
});

test('the tab is read-only: no verdict menu, no checklist of points, no title field, no 「這不是回應」, no restore button', () => {
  click('[data-point-row="p2"]');
  expect(
    target.querySelectorAll(
      '[data-point-picker], [data-point-list], [data-unlink], [data-restore], [data-points-restore], input, select, #point-moved, #point-loose',
    ).length,
  ).toBe(0);
  expect(q('#point-title').tagName).toBe('H3');
  expect(puts).toEqual([]);
});

test('a unit that replies to a unit of another point has a 回頭提 button with the title and the time; the button opens that point and marks the unit; a row of the list clears the mark', async () => {
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    scrolled.push(this.dataset.pointUnit ?? '');
  };
  app.results.points = [
    { id: 'p1', title: '捷運怎麼蓋', units: ['s0'] },
    { id: 'p2', title: '捷運的經費', units: ['s1', 's2', 's3'] },
    { id: 'p3', title: '預算多少', units: ['s4', 's5'] },
  ];
  flushSync();
  click('[data-point-row="p2"]');
  expect(all('#track-graph .tg-ref')).toEqual([]);
  expect(all('#track-graph .arrived')).toEqual([]);
  click('[data-point-row="p3"]');
  expect(
    all('#track-graph .tg-ref').map((b) => [
      b.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit,
      b.tagName,
      b.dataset.ref,
      b.dataset.refPoint,
      b.dataset.back,
      (b as HTMLButtonElement).disabled,
    ]),
  ).toEqual([
    ['s4', 'BUTTON', 's2', 'p2', 'true', false],
    ['s5', 'BUTTON', 's1', 'p2', 'true', false],
  ]);
  expect(q('[data-ref="s2"]').textContent!.replace(/\s+/g, '')).toBe('↖回頭提：捷運的經費1:00');
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s5>s4']);
  click('[data-ref="s2"]');
  expect(q('[data-point-row="p2"]').getAttribute('aria-current')).toBe('true');
  expect(q('#point-detail').dataset.point).toBe('p2');
  expect(q('#track-graph').dataset.track).toBe('p2');
  expect(q('#point-title').textContent).toBe('捷運的經費');
  expect(all('#track-graph .tg-node.arrived').map((n) => n.dataset.pointUnit)).toEqual(['s2']);
  // 等兩個畫格
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))));
  expect(scrolled).toEqual(['s2']);
  click('[data-point-row="p3"]');
  click('[data-point-row="p2"]');
  expect(all('#track-graph .arrived')).toEqual([]);
  expect(scrolled).toEqual(['s2']);
  // 不拿掉：捲動是兩個畫面之後才做，測試結束後才輪到的那一次不能丟錯
  Element.prototype.scrollIntoView = () => {};
});

test('points can overlap: a unit is in the graph of each of its points; a stack has one 回頭提 button for each other point; an indirect reply is a dotted line', () => {
  app.results.points = [
    { id: 'p1', title: '捷運怎麼蓋', units: ['s0'] },
    { id: 'p2', title: '捷運的經費', units: ['s1', 's2', 's3', 's4', 's5'] },
    { id: 'p3', title: '預算多少', units: ['s2', 's5'] },
    { id: 'p4', title: '補助', units: ['s2', 's3'] },
  ];
  flushSync();
  expect(q('[data-point-row="p3"]').textContent).toContain('2 段');
  click('[data-point-row="p2"]');
  expect(rowIds()).toEqual(['s1', 's2', 's3', 's4', 's5']);
  expect(all('#track-graph path.tg-line.via')).toEqual([]);
  click('[data-point-row="p3"]');
  expect(rowIds()).toEqual(['s2', 's5']);
  expect(all('#track-graph path.tg-line').map((l) => l.classList.contains('via'))).toEqual([true]);
  expect(all('#track-graph path.tg-hit').map((p) => [p.dataset.edge, p.dataset.spans])).toEqual([['s5>s2', '0']]);
  expect(node('s5').dataset.layer).toBe('1');
  expect(
    all('#track-graph .tg-ref').map((b) => [
      b.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit,
      b.dataset.ref,
      b.dataset.refPoint,
    ]),
  ).toEqual([
    ['s2', 's1', 'p2'],
    ['s5', 's4', 'p2'],
  ]);
  click('[data-point-row="p4"]');
  expect(all('#track-graph [data-point-unit]').map((r) => r.dataset.stackOf)).toEqual(['s2', 's2']);
  expect(
    all('#track-graph .tg-ref').map((b) => [
      b.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit,
      b.dataset.ref,
      b.dataset.refPoint,
    ]),
  ).toEqual([['s2', 's1', 'p2']]);
  click('[data-ref="s1"]');
  expect(q('#track-graph').dataset.track).toBe('p2');
  expect(all('#track-graph .tg-node.arrived').map((n) => n.dataset.pointUnit)).toEqual(['s1']);
});

test('an analysis with no points tells the user to do the reply passes again; an analysis with no exchange says so', () => {
  app.results.points = [];
  flushSync();
  expect(q('#points-empty').textContent).toContain('沒有找到交鋒');
  app.results.points = null;
  flushSync();
  expect(q('#points-none').textContent).toContain('還沒有整理討論點');
  expect(q('#points-redo').textContent).toBe('只重做交鋒分析');
  click('#points-redo');
  expect(redo).toHaveBeenCalledTimes(1);
  expect(q('#point-list')).toBeNull();
});

test('without a redo handler the tab shows no redo button, and busy disables it', () => {
  app.results.points = null;
  unmount(c!);
  c = mount(PointsTab, { target, context: appContext(app), props: { analysis: app.analysis, onSeek: () => {} } });
  flushSync();
  expect(q('#points-none')).not.toBeNull();
  expect(target.querySelector('#points-redo')).toBeNull();
  unmount(c);
  c = mount(PointsTab, {
    target,
    context: appContext(app),
    props: { analysis: app.analysis, onSeek: () => {}, onRedo: redo, busy: true },
  });
  flushSync();
  expect((q('#points-redo') as HTMLButtonElement).disabled).toBe(true);
});
