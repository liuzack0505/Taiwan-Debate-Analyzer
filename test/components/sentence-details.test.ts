// 發言清單的細項欄位：依類別顯示主題／攻擊對象／防禦方式，和提問或陳述；都可以改（onEdit）
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { labeled, whoOf } from '../../src/lib/client/util.ts';
import SentenceList from '../../src/lib/components/SentenceList.svelte';
import type { Candidate, Label, Sentence } from '../../src/lib/shared/types.ts';

const candidates: Candidate[] = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }];
const sent = (id: string, speaker = 'c1'): Sentence => ({ id, start: 1, end: 2, speaker, text: `句子${id}` }) as Sentence;
const sentences = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => sent(id));
const label = (id: string, o: Partial<Label>): Label => ({ id, function: 'acclaim', functionConfidence: 0.9, functionProbs: {}, topic: 'policy', topicConfidence: 1, target: 'none', targetConfidence: 1, defenseType: 'not_defense', defenseConfidence: 1, ...o });
const labels = new Map<string, Label>([
  ['a', label('a', { function: 'acclaim', topic: 'character', speechAct: 'assertion' })],
  ['b', label('b', { function: 'attack', target: 'c2', speechAct: 'question' })],
  ['c', label('c', { function: 'defense', defenseType: 'minimize' })],
  ['d', label('d', { function: 'other' })],
  ['e', label('e', { function: 'attack', target: 'other_actor' })], // 選項裡沒有的值：要列出來
  ['f', label('f', { function: 'defense', defenseType: 'not_defense' })], // 不屬於防禦的值：未選
]);
const eff = (id: string) => labels.get(id)?.function;
const NAMES: Record<string, Record<string, string>> = { speechAct: { question: '提問', assertion: '陳述', other: '其他' }, topic: { policy: '政策', character: '人格', none: '無' }, defense: { denial: '否認', shift_blame: '推卸責任', minimize: '淡化', corrective: '承諾改正', apology: '道歉', counter_attack: '反擊', not_defense: '—' }, function: { acclaim: '自我宣揚', attack: '攻擊', defense: '防禦', other: '其他' } };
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

test('the columns are time, speaker, unit text, category, detail, speech act and confidence, with no evidence column', () => {
  const c = show();
  expect([...target.querySelectorAll('#sentence-list thead th')].map((e) => e.textContent!.trim())).toEqual(['時間', '講者', '發言', '類別', '細項', '提問／陳述', '信心']);
  expect(target.querySelector('select[data-evidence]')).toBeNull();
  unmount(c);
});

test('every cell names its column, so a narrow screen can show each row as a card with the names', () => {
  const c = show();
  const cells = [...row('b').querySelectorAll('td')];
  expect(cells.map((td) => td.dataset.label)).toEqual(['時間', '講者', '發言', '類別', '細項', '提問／陳述', '信心']);
  // 卡片的排法靠這些 class：第一行時間、講者、類別，發言全寬，其他在下面（見 app.css 的 .sent-table）
  expect(cells.map((td) => td.className.split(' ').find((k) => k.endsWith('-cell') || k === 'conf'))).toEqual(['time-cell', 'who-cell', 'text-cell', 'cat-cell', 'detail-cell', 'act-cell', 'conf']);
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

test('the speech-act control shows the value of the unit, or "未分析" for an analysis made before speech acts', () => {
  const c = show();
  const sel = (id: string) => row(id).querySelector<HTMLSelectElement>('select[data-speech-act]')!;
  expect([sel('a').value, sel('b').value]).toEqual(['assertion', 'question']);
  expect(opts(sel('b'))).toEqual(['提問', '陳述', '其他']);
  expect(sel('c').value).toBe('');
  expect(opts(sel('c'))).toContain('未分析');
  expect(row('d').querySelector('select[data-speech-act]')).not.toBeNull(); // 「其他」類別也有
  unmount(c);
});

test('choosing a value reports the edit: the detail by its kind', () => {
  const edits: [string, unknown][] = [];
  const c = show({ onEdit: (id: string, patch: unknown) => edits.push([id, patch]) });
  const pick = (sel: HTMLSelectElement, value: string) => {
    sel.value = value;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  };
  pick(row('b').querySelector('select[data-detail]')!, 'c1');
  pick(row('c').querySelector('select[data-detail]')!, 'apology');
  pick(row('a').querySelector('select[data-detail]')!, 'policy');
  pick(row('c').querySelector('select[data-speech-act]')!, 'question');
  expect(edits).toEqual([['b', { target: 'c1' }], ['c', { defenseType: 'apology' }], ['a', { topic: 'policy' }], ['c', { speechAct: 'question' }]]);
  unmount(c);
});

test('read only: the details are text, with no selects', () => {
  const c = show({ editable: false });
  expect(target.querySelectorAll('select').length).toBe(0);
  expect(row('b').textContent).toContain('陳美玲');
  expect(row('c').textContent).toContain('淡化');
  expect(row('a').textContent).toContain('人格');
  expect(row('b').textContent).toContain('提問');
  expect(row('c').textContent).toContain('未分析');
  unmount(c);
});

test('a field that the recheck model chose again is marked, with the answer of Jev for a changed category', () => {
  const marked = new Map(labels);
  marked.set('b', label('b', { function: 'attack', functionConfidence: 0.42, speechAct: 'assertion', recheck: { function: 'defense', speechAct: 'question', topic: 'policy' } }));
  const c = show({ labels: marked });
  const mark = row('b').querySelector('[data-rechecked="b"]')!;
  expect(mark.textContent).toContain('Haiku 重選：類別、提問／陳述');
  expect(mark.textContent).toContain('Jev：防禦 42%');
  expect(mark.textContent).not.toContain('主題'); // 主題答案一樣，不算改過
  expect(row('a').querySelector('[data-rechecked]')).toBeNull();
  unmount(c);
});
