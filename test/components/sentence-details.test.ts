// 逐句清單的細項欄位：依類別顯示主題／攻擊對象／防禦方式，和有沒有具體證據；都可以改（onEdit）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { labeled, whoOf } from '../../src/lib/client/util.ts';
import SentenceList from '../../src/lib/components/SentenceList.svelte';
import type { Candidate, Label, Sentence } from '../../src/lib/shared/types.ts';

const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }];
const sent = (id: string, speaker = 'c1'): Sentence => ({ id, start: 1, end: 2, speaker, text: `句子${id}` }) as Sentence;
const sentences = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => sent(id));
const label = (id: string, o: Partial<Label>): Label => ({ id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 1, target: 'none', targetConfidence: 1, defenseType: 'not_defense', defenseConfidence: 1, hasEvidence: 0.2, isPromise: 0, ...o });
const labels = new Map<string, Label>([
  ['a', label('a', { function: 'acclaim', topic: 'character', hasEvidence: 0.9 })],
  ['b', label('b', { function: 'attack', target: 'c2' })],
  ['c', label('c', { function: 'defense', defenseType: 'minimize' })],
  ['d', label('d', { function: 'other' })],
  ['e', label('e', { function: 'attack', target: 'other_actor' })], // 選項裡沒有的值：要列出來
  ['f', label('f', { function: 'defense', defenseType: 'not_defense' })], // 不屬於防禦的值：未選
]);
const eff = (id: string) => labels.get(id)?.function;
const NAMES: Record<string, Record<string, string>> = { topic: { policy: '政策', character: '人格', none: '無' }, defense: { denial: '否認', shift_blame: '推卸責任', minimize: '淡化', corrective: '承諾改正', apology: '道歉', counter_attack: '反擊', not_defense: '—' }, function: { acclaim: '自我宣揚', attack: '攻擊', defense: '防禦', other: '其他' } };
const L = (k: string, key: string) => NAMES[k]?.[key] ?? key;
const who = (id: string) => whoOf(candidates, id);
const cands = labeled(candidates);

let target: HTMLElement;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => target.remove());
const row = (id: string) => target.querySelector<HTMLElement>(`tr[data-sentence="${id}"]`)!;
const opts = (el: Element | null) => [...(el?.querySelectorAll('option') ?? [])].map((o) => o.textContent!.trim());
const show = (props: Record<string, unknown> = {}) => {
  const c = mount(SentenceList, { target, props: { sentences, labels, eff, cands, who, L, editable: true, pageSize: 100, ...props } });
  flushSync();
  return c;
};

test('the columns are time, speaker, sentence, category, detail, evidence and confidence', () => {
  const c = show();
  expect([...target.querySelectorAll('#sentence-list thead th')].map((e) => e.textContent!.trim())).toEqual(['時間', '講者', '句子', '類別', '細項', '具體證據', '信心']);
  unmount(c);
});

test('the detail control follows the category: topic, target, defense method, nothing for other', () => {
  const c = show();
  const a = row('a').querySelector<HTMLSelectElement>('select[data-detail]')!;
  expect([a.dataset.detail, opts(a), a.value]).toEqual(['topic', ['政策', '人格'], 'character']);
  const b = row('b').querySelector<HTMLSelectElement>('select[data-detail]')!;
  expect([b.dataset.detail, opts(b), b.value]).toEqual(['target', ['林志明', '陳美玲', '無'], 'c2']);
  const cc = row('c').querySelector<HTMLSelectElement>('select[data-detail]')!;
  expect([cc.dataset.detail, opts(cc), cc.value]).toEqual(['defenseType', ['否認', '推卸責任', '淡化', '承諾改正', '道歉'], 'minimize']);
  expect(row('d').querySelector('select[data-detail]')).toBeNull();
  expect(row('d').querySelector('select[data-evidence]')).toBeNull();
  unmount(c);
});

test('a value the control does not offer is listed and kept; a value that does not fit the category shows "未選"', () => {
  const c = show();
  const e = row('e').querySelector<HTMLSelectElement>('select[data-detail]')!;
  expect(opts(e)).toEqual(['林志明', '陳美玲', '無', '非候選人']);
  expect(e.value).toBe('other_actor');
  const f = row('f').querySelector<HTMLSelectElement>('select[data-detail]')!;
  expect(f.value).toBe('');
  expect(opts(f)).toContain('未選');
  unmount(c);
});

test('the evidence control shows yes or no for the three categories', () => {
  const c = show();
  expect(row('a').querySelector<HTMLSelectElement>('select[data-evidence]')!.value).toBe('yes');
  expect(row('b').querySelector<HTMLSelectElement>('select[data-evidence]')!.value).toBe('no');
  unmount(c);
});

test('choosing a value reports the edit: the detail by its kind, the evidence as a boolean', () => {
  const edits: [string, unknown][] = [];
  const c = show({ onEdit: (id: string, patch: unknown) => edits.push([id, patch]) });
  const pick = (sel: HTMLSelectElement, value: string) => {
    sel.value = value;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  };
  pick(row('b').querySelector('select[data-detail]')!, 'c1');
  pick(row('c').querySelector('select[data-detail]')!, 'apology');
  pick(row('a').querySelector('select[data-detail]')!, 'policy');
  pick(row('b').querySelector('select[data-evidence]')!, 'yes');
  expect(edits).toEqual([['b', { target: 'c1' }], ['c', { defenseType: 'apology' }], ['a', { topic: 'policy' }], ['b', { hasEvidence: true }]]);
  unmount(c);
});

test('read only: the details are text, with no selects', () => {
  const c = show({ editable: false });
  expect(target.querySelectorAll('select').length).toBe(0);
  expect(row('b').textContent).toContain('陳美玲');
  expect(row('c').textContent).toContain('淡化');
  expect(row('a').textContent).toContain('人格');
  unmount(c);
});
