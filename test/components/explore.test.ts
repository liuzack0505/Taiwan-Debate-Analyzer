// 探索頁的元件：文章（段落、標題、類別底線）、結論（有和沒有摘要）、回應鏈清單（上一條、下一條、展開的單位）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { paragraphs, type ChainRow } from '../../src/lib/shared/explore.ts';
import type { Sentence, SummaryFile } from '../../src/lib/shared/types.ts';
import ExploreArticle from '../../src/lib/components/explore/ExploreArticle.svelte';
import ExploreConclusion from '../../src/lib/components/explore/ExploreConclusion.svelte';
import ChainPanel from '../../src/lib/components/explore/ChainPanel.svelte';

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

test('the conclusion: ideas with their number of sources, a click reports the idea; no summary says so', () => {
  const summary: SummaryFile = { model: 'm', at: '', candidates: [{ id: 'c1', inputIds: [], directions: [{ title: '交通', ideas: [{ text: '興建捷運綠線', sentenceIds: ['s2', 's4'] }] }] }] };
  const onIdea = vi.fn();
  put(ExploreConclusion, { summary, who, selected: 'c1|0|0', onIdea });
  expect(q('.ex-dir h4').textContent).toBe('交通');
  expect(q('[data-idea="c1|0|0"]').textContent).toContain('2 句');
  expect(q('[data-idea="c1|0|0"]').getAttribute('aria-pressed')).toBe('true');
  q('[data-idea="c1|0|0"]').click();
  expect(onIdea).toHaveBeenCalledWith('c1|0|0');
  unmount(c!);
  target.remove();
  put(ExploreConclusion, { summary: null, who, selected: null, onIdea });
  expect(q('#ex-no-summary').textContent).toContain('還沒有產生結論');
});

test('the chain card shows one chain at a time: position, previous and next, its units, and it folds up', async () => {
  const rows: ChainRow[] = [
    { id: 's3', start: 30, speaker: 'c2', preview: '請問捷運錢從哪裡來？', size: 2, verdicts: [{ cand: 'c1', answered: 'none' }] },
    { id: 's7', start: 70, speaker: 'c1', preview: '另一條', size: 3, verdicts: [] },
  ];
  const onSelect = vi.fn();
  const onUnit = vi.fn();
  // 還沒選：說明怎麼開始，› 選第一條
  put(ChainPanel, { rows, analyzed: true, selectedId: null, units: [], focusId: null, who, L, onSelect, onUnit });
  expect(q('#chain-count').textContent).toBe('2 條');
  expect(q('#chain-hint')).not.toBeNull();
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith('s3');
  unmount(c!);
  target.remove();

  put(ChainPanel, { rows, analyzed: true, selectedId: 's3', units: [units[3], units[4]], focusId: 's4', who, L, onSelect, onUnit });
  expect(q('#chain-count').textContent).toBe('1 / 2');
  expect(all('[data-chain]').map((x) => x.dataset.chain)).toEqual(['s3']);
  expect(q('#chain-current .pv').textContent).toBe('請問捷運錢從哪裡來？');
  expect(q('#chain-current .vd').textContent).toBe('林志明：沒有回答');
  expect((q('#chain-prev') as HTMLButtonElement).disabled).toBe(true);
  q('#chain-next').click();
  expect(onSelect).toHaveBeenLastCalledWith('s7');
  expect(all('[data-chain-unit]').map((x) => x.dataset.chainUnit)).toEqual(['s3', 's4']);
  expect(q('[data-chain-unit="s4"]').classList.contains('focus')).toBe(true);
  q('[data-chain-unit="s4"]').click();
  expect(onUnit).toHaveBeenCalledWith('s4');

  // 收起來只留標題列（還能換鏈），再展開
  q('#chain-fold').click();
  flushSync();
  expect(q('#chain-fold').getAttribute('aria-expanded')).toBe('false');
  expect(q('#chain-body')).toBeNull();
  expect(q('#chain-next')).not.toBeNull();
  q('#chain-fold').click();
  flushSync();
  expect(q('#chain-current')).not.toBeNull();
});

test('the chain panel without reply links says the chains were not analyzed', () => {
  put(ChainPanel, { rows: [], analyzed: false, selectedId: null, units: [], focusId: null, who, L, onSelect: () => {}, onUnit: () => {} });
  expect(q('#chains-none').textContent).toContain('沒有分析回應鏈');
});
