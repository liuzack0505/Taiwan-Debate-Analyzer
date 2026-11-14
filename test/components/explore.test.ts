// 探索頁的元件：文章（段落、標題、類別底線）；面板（四個模式的分頁、收起）和每個模式：回應鏈（一次一條、交鋒表）、結論（選候選人和方向、主張的依據）、
// 發言組成（段落篩選）、攻擊（矩陣的一格、一次一句、回到表格）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { paragraphs, type ChainRow, type TreeRow } from '../../src/lib/shared/explore.ts';
import type { Label, Sentence, SummaryFile } from '../../src/lib/shared/types.ts';
import ExploreArticle from '../../src/lib/components/explore/ExploreArticle.svelte';
import ExplorePanel from '../../src/lib/components/explore/ExplorePanel.svelte';
import ChainMode from '../../src/lib/components/explore/ChainMode.svelte';
import ConclusionMode from '../../src/lib/components/explore/ConclusionMode.svelte';
import AttackMode from '../../src/lib/components/explore/AttackMode.svelte';
import Composition from '../../src/lib/components/Composition.svelte';
import { attackPairs } from '../../src/lib/shared/attacks.ts';
import { createRawSnippet } from 'svelte';

const COLORS: Record<string, string> = { c1: '#a', c2: '#b', mod: '#c' };
const who = (id: string) => ({ id, label: id, short: id, color: COLORS[id] ?? '#d', name: { c1: '林志明', c2: '陳美玲' }[id], mod: id === 'mod' });
const L = (kind: string, key: string) => ({ section: { statement: '申論', cross: '交叉詰問' }, answered: { none: '沒有回答', reply: '有回答' } } as Record<string, Record<string, string>>)[kind]?.[key] ?? key;
const u = (idx: number, speaker: string, text: string): Sentence => ({ id: `s${idx}`, idx, speaker, start: idx * 10, end: idx * 10 + 9, text, cue: idx });
const units = [u(0, 'mod', '歡迎各位。'), u(1, 'c1', '我是一號。'), u(2, 'c1', '我的政見是蓋捷運。'), u(3, 'c2', '請問捷運錢從哪裡來？'), u(4, 'c1', '中央會補助。')];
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
  put(ExploreArticle, { paras: paragraphs(units, sections), who, L, fnOf: (id: string) => ({ s1: 'other', s2: 'acclaim', s3: 'attack', s4: 'defense' })[id], lit: null, focusId: null, inChain: (id: string) => ['s3', 's4'].includes(id), onUnit });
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
  put(ExploreArticle, { paras: paragraphs(units, sections), who, L, fnOf: () => undefined, lit: new Set(['s3', 's4']), focusId: 's4', inChain: () => true, onUnit: () => {} });
  expect(q('#ex-article').classList.contains('has-lit')).toBe(true);
  expect(all('.u.lit').map((x) => x.dataset.unit)).toEqual(['s3', 's4']);
  expect(q('.u.focus').dataset.unit).toBe('s4');
});

test('the panel has four tabs in order, marks the current one, reports a tab change and folds up, also with the handle of the phone sheet', () => {
  const onMode = vi.fn();
  const children = createRawSnippet((open: () => boolean) => ({ render: () => `<p id="body-probe">${open() ? 'open' : 'folded'}</p>` }));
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

const rows: ChainRow[] = [
  { id: 's3', title: '捷運的經費', start: 30, speaker: 'c2', preview: '請問捷運錢從哪裡來？', size: 2, verdicts: [{ key: 's3:c1', question: 's3', cand: 'c1', answered: 'none' }] },
  { id: 's7', title: '另一個', start: 70, speaker: 'c1', preview: '另一條', size: 3, verdicts: [] },
];
const tree: TreeRow[] = [
  { id: 's3', parent: null, depth: 0, role: 'question', edited: false, verdicts: [] },
  { id: 's4', parent: 's3', depth: 1, role: 'answer', edited: false, verdicts: [rows[0].verdicts[0]] },
];
const chainProps = { rows, analyzed: true, who, L, all: units, judgmentKeys: ['s3:c1'], judgmentOf: () => ({ answered: 'none' as const }), sections, cands: [who('c1'), who('c2')] };

test('the chain mode: the chain list and the exchange table without a chain, then one chain at a time as a tree; folded keeps the counter', () => {
  const onSelect = vi.fn();
  const onUnit = vi.fn();
  put(ChainMode, { ...chainProps, selectedId: null, units: [], focusId: null, onSelect, onUnit });
  expect(q('#chain-count').textContent).toBe('2 個');
  expect(q('[data-chain-row="s3"] .tx').textContent).toBe('捷運的經費');
  expect(q('#chain-hint')).toBeNull();
  expect(q('#exchange-counts [data-cand="c1"] [data-kind="cross"]').textContent).toContain('沒有回答 1');
  // 全部回應鏈的清單：點一條就選它
  expect(all('[data-chain-row]').map((x) => x.dataset.chainRow)).toEqual(['s3', 's7']);
  expect(q('[data-chain-row="s3"] .vd-ico').textContent).toBe('✕');
  expect(q('#verdict-legend').textContent).toContain('隱含：沒有直接說，但從內容可推出答案');
  q('[data-chain-row="s7"]').click();
  expect(onSelect).toHaveBeenLastCalledWith('s7');
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith('s3');
  q('#chain-prev').click();
  expect(onSelect).toHaveBeenLastCalledWith('s7');
  unmount(c!);
  target.remove();

  put(ChainMode, { ...chainProps, selectedId: 's3', units: [units[3], units[4]], tree, focusId: 's4', onSelect, onUnit });
  expect(q('#chain-count').textContent).toBe('1 / 2');
  expect(q('#exchanges')).toBeNull();
  expect(q('#chain-list')).toBeNull();
  expect(q('#chain-name').textContent).toBe('捷運的經費');
  expect(q('#chain-current .vd-sum').getAttribute('aria-label')).toBe('回答判斷：沒有回答 1');
  expect(all('[data-tree-row] .role').map((x) => x.textContent)).toEqual(['問', '答']);
  // 唯讀：判斷只顯示，沒有「這不是回應」
  expect(q('[data-tree-row="s4"] .vd-edit').textContent).toContain('林志明');
  expect(q('[data-verdict]')).toBeNull();
  expect(q('[data-unlink]')).toBeNull();
  q('#chain-prev').click();
  expect(onSelect).toHaveBeenLastCalledWith(null);
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith('s7');
  expect(all('[data-chain-unit]').map((x) => x.dataset.chainUnit)).toEqual(['s3', 's4']);
  expect(q('[data-chain-unit="s4"]').classList.contains('focus')).toBe(true);
  q('[data-chain-unit="s4"]').click();
  expect(onUnit).toHaveBeenCalledWith('s4');
  unmount(c!);
  target.remove();

  put(ChainMode, { ...chainProps, selectedId: 's3', units: [units[3], units[4]], tree, focusId: null, onSelect, onUnit, open: false });
  expect(q('#chain-body')).toBeNull();
  expect(q('#chain-count').textContent).toBe('1 / 2');
  expect(q('#chain-next')).not.toBeNull();
  unmount(c!);
  target.remove();

  // 最後一條按下一條回到統計
  put(ChainMode, { ...chainProps, selectedId: 's7', units: [], focusId: null, onSelect, onUnit });
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith(null);
});

test('the chain mode for a clicked unit: the arrows step only through the points of that unit; one point has no arrows', () => {
  const onSelect = vi.fn();
  const three: ChainRow[] = [...rows, { id: 's9', title: '第三個', start: 90, speaker: 'c1', preview: '第三', size: 2, verdicts: [] }];
  const base = { ...chainProps, rows: three, units: [], focusId: null, onSelect, onUnit: () => {} };
  put(ChainMode, { ...base, selectedId: 's9', scope: ['s3', 's9'] });
  expect(q('#chain-scope').textContent).toBe('這個單位的討論點');
  expect(q('#chain-count').textContent).toBe('2 / 2');
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith('s3'); // 圈只有這兩個，沒有統計
  q('#chain-prev').click();
  expect(onSelect).toHaveBeenLastCalledWith('s3');
  unmount(c!);
  target.remove();

  // 收起來：還是這個單位的那一組
  put(ChainMode, { ...base, selectedId: 's3', scope: ['s3', 's9'], open: false });
  expect(q('#chain-count').textContent).toBe('1 / 2');
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith('s9');
  unmount(c!);
  target.remove();

  // 這個單位只在一個討論點：只有標題
  put(ChainMode, { ...base, selectedId: 's7', scope: ['s7'] });
  expect(q('#chain-scope').textContent).toBe('這個單位的討論點');
  expect(q('#chain-count')).toBeNull();
  expect(q('#chain-prev')).toBeNull();
  expect(q('#chain-next')).toBeNull();
  unmount(c!);
  target.remove();

  // 沒有點單位：全部討論點
  put(ChainMode, { ...base, selectedId: 's7', scope: null });
  expect(q('#chain-scope')).toBeNull();
  expect(q('#chain-count').textContent).toBe('2 / 3');
});

test('the chain mode without reply links says the chains were not analyzed', () => {
  put(ChainMode, { ...chainProps, rows: [], analyzed: false, selectedId: null, units: [], focusId: null, onSelect: () => {}, onUnit: () => {} });
  expect(q('#chains-none').textContent).toContain('沒有整理討論點');
});

const summary: SummaryFile = {
  model: 'm',
  at: '',
  candidates: [
    { id: 'c1', inputIds: [], directions: [{ title: '交通', ideas: [{ text: '興建捷運綠線', sentenceIds: ['s2', 's4'] }] }, { title: '財政', ideas: [{ text: '爭取中央補助', sentenceIds: ['s4'] }, { text: '發行公債', sentenceIds: [] }] }] },
    { id: 'c2', inputIds: [], directions: [{ title: '教育', ideas: [{ text: '增加幼兒園', sentenceIds: ['s3'] }] }] },
  ],
};

test('the conclusion mode: switch the candidate and the direction, click an idea; a selected idea lists its units with steps and cancel', () => {
  const onIdea = vi.fn();
  const fns = { onStep: vi.fn(), onUnit: vi.fn(), onCancel: vi.fn() };
  put(ConclusionMode, { summary, who, selected: null, at: 0, units: [], focusId: null, onIdea, ...fns });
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

  put(ConclusionMode, { summary, who, selected: 'c1|0|0', at: 0, units: [units[2], units[4]], focusId: 's2', onIdea, ...fns });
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

  put(ConclusionMode, { summary: null, who, selected: null, at: 0, units: [], focusId: null, onIdea, ...fns });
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
  put(Composition, { sentences: units, labels, eff, cands: [who('c1'), who('c2')], who, L, sections });
  const total = () => q('#comp .comp-card .comp-total').textContent;
  expect(total()).toBe('共 3 段');
  q('[data-section-filter="cross"]').click();
  flushSync();
  expect(total()).toBe('共 1 段');
});

test('the attack mode: the matrix; a cell shows one attack at a time with its replies, previous and next, and back', () => {
  const parentOf = (id: string) => (id === 's3' ? 's2' : null);
  const L = (kind: string, key: string) => `${kind}:${key}`;
  const fns = { onCell: vi.fn(), onIndex: vi.fn(), onBack: vi.fn(), onUnit: vi.fn() };
  const base = { sentences: units, labels, eff, L, cands: [who('c1'), who('c2')], who, focusId: null };
  put(AttackMode, { ...base, cell: null, items: [], index: 0, ...fns });
  expect(q('[data-cell="c1:c2"]').textContent).toBe('2');
  q('[data-cell="c1:c2"]').click();
  expect(fns.onCell).toHaveBeenCalledWith('c1', 'c2');
  unmount(c!);
  target.remove();

  const items = attackPairs({ sentences: units, labels, eff, parentOf, attacker: 'c1', target: 'c2' });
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
