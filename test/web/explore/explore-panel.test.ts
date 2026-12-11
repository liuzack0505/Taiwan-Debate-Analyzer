// 探索頁的元件：文章（段落、標題、類別底線）；面板（四個模式的分頁、收起）和每個模式：回應鏈（一次一條、交鋒表）、結論（選候選人和方向、主張的依據）、
// 發言組成（段落篩選）、攻擊（矩陣的一格、一次一句、回到表格）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { paragraphs } from '#lib/web/explore/utils/explore-layout.ts';
import type { SummaryFile } from '#lib/definition/type/summary.ts';
import type { Label, Sentence } from '#lib/definition/type/unit.ts';
import ExploreArticle from '#lib/web/explore/components/ExploreArticle.svelte';
import ExplorePanel from '#lib/web/explore/components/ExplorePanel.svelte';
import ChainMode from '#lib/web/explore/components/ChainMode.svelte';
import ConclusionMode from '#lib/web/explore/components/ConclusionMode.svelte';
import AttackMode from '#lib/web/explore/components/AttackMode.svelte';
import Composition from '#lib/web/shared/components/Composition.svelte';
import { viewOf } from '../../helpers/analysis-view.ts';
import { ExploreController } from '#lib/web/explore/states/explore-controller.svelte.ts';
import { createRawSnippet } from 'svelte';

const COLORS: Record<string, string> = { c1: '#a', c2: '#b', mod: '#c' };
const NAMES: Record<string, string> = { c1: '林志明', c2: '陳美玲', mod: '主持人' };
const who = (id: string) => ({
  id,
  label: id,
  short: id,
  color: COLORS[id] ?? '#d',
  name: NAMES[id],
  displayName: NAMES[id] ?? id,
  role: id === 'mod',
});
const L = (kind: string, key: string) =>
  (
    ({ section: { statement: '申論', cross: '交叉詰問' }, answered: { none: '沒有回答', reply: '有回答' } }) as Record<
      string,
      Record<string, string>
    >
  )[kind]?.[key] ?? key;
const u = (idx: number, speaker: string, text: string): Sentence => ({
  id: `s${idx}`,
  idx,
  speaker,
  start: idx * 10,
  end: idx * 10 + 9,
  text,
  cue: idx,
});
const units = [
  u(0, 'mod', '歡迎各位。'),
  u(1, 'c1', '我是一號。'),
  u(2, 'c1', '我的政見是蓋捷運。'),
  u(3, 'c2', '請問捷運錢從哪裡來？'),
  u(4, 'c1', '中央會補助。'),
];
const sections = [
  { from: 0, to: 2, kind: 'statement' as const },
  { from: 3, to: 4, kind: 'cross' as const },
];

let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
const put = (C: any, props: Record<string, unknown>) => {
  target = document.createElement('div');
  document.body.append(target);
  c = mount(C, { target, props });
  flushSync();
};
afterEach(() => {
  if (c) unmount(c);
  target?.remove();
  c = null;
});
const q = (s: string) => target.querySelector<HTMLElement>(s)!;
const all = (s: string) => [...target.querySelectorAll<HTMLElement>(s)];

test('the article: a paragraph per turn, section headings, category marks only on candidates, a click reports the unit', () => {
  const onUnit = vi.fn();
  put(ExploreArticle, {
    paras: paragraphs(units, sections),
    who,
    L,
    fnOf: (id: string) => ({ s1: 'other', s2: 'acclaim', s3: 'attack', s4: 'defense' })[id],
    lit: null,
    focusId: null,
    inChain: (id: string) => ['s3', 's4'].includes(id),
    onUnit,
  });
  expect(all('[data-para]').map((p) => p.dataset.speaker)).toEqual(['mod', 'c1', 'c2', 'c1']);
  expect(all('.ex-section').map((h) => h.textContent)).toEqual(['申論', '交叉詰問']);
  expect(q('[data-para="s1"] .name').textContent).toBe('林志明');
  expect(q('[data-para="s0"] .name').textContent).toBe('主持人');
  expect(q('[data-unit="s0"]').classList.contains('fn')).toBe(false);
  expect(q('[data-unit="s2"]').dataset.fn).toBe('acclaim');
  q('[data-unit="s3"]').click();
  expect(onUnit).toHaveBeenCalledWith('s3');
});

test('the article fades all but the lit units and marks the focused one', () => {
  put(ExploreArticle, {
    paras: paragraphs(units, sections),
    who,
    L,
    fnOf: () => undefined,
    lit: new Set(['s3', 's4']),
    focusId: 's4',
    inChain: () => true,
    onUnit: () => {},
  });
  expect(q('#ex-article').classList.contains('has-lit')).toBe(true);
  expect(all('.u.lit').map((x) => x.dataset.unit)).toEqual(['s3', 's4']);
  expect(q('.u.focus').dataset.unit).toBe('s4');
});

test('the panel has four tabs in order, marks the current one, reports a tab change and folds up, also with the handle of the phone sheet', () => {
  const onMode = vi.fn();
  const children = createRawSnippet((open: () => boolean) => ({
    render: () => `<p id="body-probe">${open() ? 'open' : 'folded'}</p>`,
  }));
  put(ExplorePanel, { mode: 'composition', onMode, children });
  expect(all('[role="tab"]').map((t) => t.textContent)).toEqual(['發言組成', '討論點', '攻擊', '結論']);
  expect(q('[data-mode="composition"]').getAttribute('aria-selected')).toBe('true');
  q('[data-mode="attacks"]').click();
  expect(onMode).toHaveBeenCalledWith('attacks');
  q('[data-mode="composition"]').click();
  expect(onMode).toHaveBeenCalledTimes(1); // 已經選了的分頁不算
  expect(q('#body-probe').textContent).toBe('open');
  q('#panel-fold').click();
  flushSync();
  expect(q('#panel-fold').getAttribute('aria-expanded')).toBe('false');
  expect(q('#explore-panel').classList.contains('folded')).toBe(true);
  // 手機的把手（鍵盤和讀螢幕的人用收起按鈕）：點一下切換，往下滑收起、往上滑展開
  const handle = q('#sheet-handle');
  expect(handle.getAttribute('aria-hidden')).toBe('true');
  const swipe = (dy: number) => {
    handle.dispatchEvent(new MouseEvent('pointerdown', { clientY: 500, bubbles: true }));
    handle.dispatchEvent(new MouseEvent('pointerup', { clientY: 500 + dy, bubbles: true }));
    flushSync();
  };
  swipe(0);
  expect(q('#panel-fold').getAttribute('aria-expanded')).toBe('true');
  swipe(80);
  expect(q('#panel-fold').getAttribute('aria-expanded')).toBe('false');
  swipe(80);
  expect(q('#panel-fold').getAttribute('aria-expanded')).toBe('false'); // 已經收起來，往下滑還是收起
  swipe(-80);
  expect(q('#panel-fold').getAttribute('aria-expanded')).toBe('true');
});

const rows = [
  { id: 'p1', title: '捷運的經費', size: 2 },
  { id: 'p2', title: '另一個', size: 3 },
];
const byId = new Map(units.map((x) => [x.id, x]));
const chainProps = { rows, analyzed: true, who, byId };

test('the chain mode: the list of all points with the selected one marked, the title row with no arrows and no position; folded keeps the title', () => {
  const onSelect = vi.fn();
  put(ChainMode, { ...chainProps, selectedId: 'p1', onSelect });
  // 最上面一列：「討論點」和選了的那個的標題；沒有 ‹ ›，沒有第幾個
  expect(q('#chain-title').textContent).toBe('討論點捷運的經費');
  expect(q('#chain-name').textContent).toBe('捷運的經費');
  expect(q('#chain-prev, #chain-next, #chain-count, #chain-scope')).toBeNull();
  // 清單：第幾個、標題、幾段；選了的那個標出來；沒有樹、沒有交鋒表、沒有回答判斷
  expect(all('[data-chain-row]').map((x) => x.dataset.chainRow)).toEqual(['p1', 'p2']);
  expect(q('[data-chain-row="p1"]').textContent!.replace(/\s+/g, ' ').trim()).toBe('1 捷運的經費 2 段');
  expect(q('[data-chain-row="p1"]').getAttribute('aria-current')).toBe('true');
  expect(q('[data-chain-row="p2"]').getAttribute('aria-current')).toBeNull();
  expect(
    q(
      '[data-tree-row], [data-chain-unit], #chain-current, #exchange-counts, #exchanges, .vd-ico, #verdict-legend, [data-unlink]',
    ),
  ).toBeNull();
  q('[data-chain-row="p2"]').click();
  expect(onSelect).toHaveBeenLastCalledWith('p2');
  // 已經選了的也可以再點（回到圖的最上面）
  q('[data-chain-row="p1"]').click();
  expect(onSelect).toHaveBeenLastCalledWith('p1');
  unmount(c!);
  target.remove();

  put(ChainMode, { ...chainProps, selectedId: 'p2', onSelect, open: false });
  expect(q('#chain-body')).toBeNull();
  expect(q('#chain-name').textContent).toBe('另一個');
  expect(q('#chain-prev, #chain-next')).toBeNull();
});

test('the chain mode shows the replied-to units in place of the list while the pointer is on a line or a box', () => {
  put(ChainMode, { ...chainProps, selectedId: 'p1', onSelect: () => {}, replied: [{ id: 's3', spans: [[0, 2]] }] });
  expect(q('#replied-units .ru-h').textContent).toBe('回應的是');
  expect(all('[data-replied-unit]').map((x) => x.dataset.repliedUnit)).toEqual(['s3']);
  expect(q('[data-replied-unit="s3"] .name').textContent).toBe('陳美玲');
  expect(q('[data-replied-unit="s3"] mark').textContent).toBe('請問');
  // 清單只是藏起來（捲到哪裡會留著）
  expect(q('#chain-list').hidden).toBe(true);
  expect(all('[data-chain-row]')).toHaveLength(2);
  unmount(c!);
  target.remove();

  put(ChainMode, { ...chainProps, selectedId: 'p1', onSelect: () => {}, replied: [] });
  expect(q('#replied-units')).toBeNull();
  expect(q('#chain-list').hidden).toBe(false);
});

test('the chain mode without reply links says the chains were not analyzed', () => {
  put(ChainMode, { ...chainProps, rows: [], analyzed: false, selectedId: null, onSelect: () => {} });
  expect(q('#chains-none').textContent).toContain('沒有整理討論點');
});

const summary: SummaryFile = {
  model: 'm',
  at: '',
  candidates: [
    {
      id: 'c1',
      inputIds: [],
      directions: [
        { title: '交通', ideas: [{ text: '興建捷運綠線', sentenceIds: ['s2', 's4'] }] },
        {
          title: '財政',
          ideas: [
            { text: '爭取中央補助', sentenceIds: ['s4'] },
            { text: '發行公債', sentenceIds: [] },
          ],
        },
      ],
    },
    { id: 'c2', inputIds: [], directions: [{ title: '教育', ideas: [{ text: '增加幼兒園', sentenceIds: ['s3'] }] }] },
  ],
};

test('the conclusion mode: switch the candidate and the direction, click an idea; a selected idea lists its units with steps and cancel', () => {
  const onIdea = vi.fn();
  const fns = { onStep: vi.fn(), onUnit: vi.fn(), onCancel: vi.fn() };
  // 候選人和方向在控制器裡：面板讀它（getter 讓 props 跟著變），‹ › 回報給它
  const ctl = new ExploreController(() => viewOf({ units, summary, who }), {
    move() {},
    seek: () => false,
    pause() {},
    unpick() {},
    hideTip() {},
    hideEdge() {},
  });
  const withConclusion = (props: Record<string, unknown>) =>
    Object.assign(
      {
        get cand() {
          return ctl.conclusion.cand;
        },
        get dir() {
          return ctl.conclusion.dir;
        },
        onCand: (by: number) => ctl.turnCand(by),
        onDir: (by: number) => ctl.turnDir(by),
      },
      props,
    ); // 不展開：getter 才會一直讀控制器
  put(
    ConclusionMode,
    withConclusion({ summary, who, selected: null, idea: null, at: 0, units: [], focusId: null, onIdea, ...fns }),
  );
  const candNow = () => q('[data-idea-cand]').dataset.ideaCand;
  const dirNow = () => q('[data-idea-dir]').textContent;
  expect(candNow()).toBe('c1');
  expect(dirNow()).toBe('交通');
  expect(q('#idea-dir-title').textContent).toContain('1 / 2');
  expect(all('[data-idea]').map((b) => b.dataset.idea)).toEqual(['c1|0|0']);
  q('#idea-dir-next').click();
  flushSync();
  expect(dirNow()).toBe('財政');
  expect(all('[data-idea]').map((b) => b.dataset.idea)).toEqual(['c1|1|0', 'c1|1|1']);
  expect(q('[data-idea="c1|1|0"]').textContent).toContain('1 句');
  q('#idea-dir-next').click(); // 一個圈：最後一個方向的下一個是第一個
  flushSync();
  expect(dirNow()).toBe('交通');
  q('#idea-cand-prev').click(); // 第一位的上一位是最後一位
  flushSync();
  expect(candNow()).toBe('c2');
  expect(dirNow()).toBe('教育');
  expect(q('#idea-dir-next')).toBeNull(); // 只有一個方向，沒有可以換的
  q('#idea-cand-next').click();
  flushSync();
  expect(candNow()).toBe('c1');
  q('#idea-cand-next').click();
  flushSync();
  q('[data-idea="c2|0|0"]').click();
  expect(onIdea).toHaveBeenCalledWith('c2|0|0');
  unmount(c!);
  target.remove();

  put(
    ConclusionMode,
    withConclusion({
      summary,
      who,
      selected: 'c1|0|0',
      idea: { text: '興建捷運綠線' },
      at: 0,
      units: [units[2], units[4]],
      focusId: 's2',
      onIdea,
      ...fns,
    }),
  );
  expect(q('#idea-current').textContent).toContain('興建捷運綠線');
  expect(q('#idea-count').textContent).toBe('第 1 / 2 句');
  q('#idea-prev').click();
  expect(fns.onStep).toHaveBeenCalledWith(-1);
  q('#idea-next').click();
  expect(fns.onStep).toHaveBeenCalledWith(1);
  expect(all('[data-idea-unit]').map((x) => x.dataset.ideaUnit)).toEqual(['s2', 's4']);
  q('[data-idea-unit="s4"]').click();
  expect(fns.onUnit).toHaveBeenCalledWith('s4');
  q('#idea-cancel').click();
  expect(fns.onCancel).toHaveBeenCalled();
  unmount(c!);
  target.remove();

  put(ConclusionMode, {
    summary: null,
    who,
    cand: null,
    dir: 0,
    onCand() {},
    onDir() {},
    selected: null,
    idea: null,
    at: 0,
    units: [],
    focusId: null,
    onIdea,
    ...fns,
  });
  expect(q('#ex-no-summary').textContent).toContain('還沒有產生結論');
});

const lab = (fn: string, target?: string): Label => ({ function: fn, topic: 'policy', target }) as unknown as Label;
const labels = new Map<string, Label>([
  ['s1', lab('acclaim')],
  ['s2', lab('attack', 'c2')],
  ['s3', lab('defense')],
  ['s4', lab('attack', 'c2')],
]);
const eff = (id: string) => (labels.get(id) as unknown as { function: string } | undefined)?.function;

test('the composition counts only the chosen section', () => {
  put(Composition, { analysis: viewOf({ units, labels, eff, cands: [who('c1'), who('c2')], who, L, sections }) });
  const total = () => q('#comp .comp-card .comp-total').textContent;
  expect(total()).toBe('共 3 段');
  q('[data-section-filter="cross"]').click();
  flushSync();
  expect(total()).toBe('共 1 段');
});

test('the attack mode: the matrix; a cell shows one attack at a time with its replies, previous and next, and back', () => {
  const repliesTo = (id: string) => (id === 's2' ? ['s3'] : []);
  const L = (kind: string, key: string) => `${kind}:${key}`;
  const fns = { onCell: vi.fn(), onIndex: vi.fn(), onBack: vi.fn(), onUnit: vi.fn() };
  const analysis = viewOf({ units, labels, eff, L, cands: [who('c1'), who('c2')], who, repliesTo });
  const base = { analysis, focusId: null };
  put(AttackMode, { ...base, cell: null, items: [], index: 0, ...fns });
  expect(q('[data-cell="c1:c2"]').textContent).toBe('2');
  q('[data-cell="c1:c2"]').click();
  expect(fns.onCell).toHaveBeenCalledWith('c1', 'c2');
  unmount(c!);
  target.remove();

  const items = analysis.attacks('c1', 'c2');
  put(AttackMode, { ...base, cell: { a: 'c1', t: 'c2' }, items, index: 0, ...fns });
  expect(q('#attack-head').textContent).toContain('林志明 → 陳美玲');
  expect(q('#attack-count').textContent).toBe('1 / 2');
  expect(q('#attack-current').dataset.attack).toBe('s2');
  expect(all('[data-attack-unit]').map((x) => x.dataset.attackUnit)).toEqual(['s2', 's3']);
  q('#attack-prev').click(); // 一個圈：第一句的上一句是最後一句
  expect(fns.onIndex).toHaveBeenLastCalledWith(1);
  q('#attack-next').click();
  expect(fns.onIndex).toHaveBeenLastCalledWith(1);
  q('[data-attack-unit="s3"]').click();
  expect(fns.onUnit).toHaveBeenCalledWith('s3');
  q('#attack-back').click();
  expect(fns.onBack).toHaveBeenCalled();
  unmount(c!);
  target.remove();

  put(AttackMode, { ...base, cell: { a: 'c1', t: 'c2' }, items, index: 1, ...fns });
  expect(q('#attack-current').dataset.attack).toBe('s4');
  expect(q('#attack-no-reply').textContent).toContain('沒有找到回應');
});
