// 第 4 步的「討論點」分頁：清單、選一個討論點看它的樹、改標題、每一列的「討論點」勾選單（一個單位可以在好幾個）、
// 不在討論點的單位、移出的單位和復原、「這不是回應」、回答判斷的選單、說明和圖例、沒有討論點時的提示。用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence } from '../../src/lib/shared/types.ts';
import { ANSWERED_LABELS, NON_REPLY_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: PointsTab } = await import('../../src/lib/components/PointsTab.svelte');

// 主持人問（s0），林志明問（s1），陳美玲答兩句（s2、s3），林志明追問（s4），陳美玲再答（s5）；s6、s7 是另一件事；s8 不在任何討論點
const texts = ['請問兩位捷運怎麼蓋？', '請問捷運的錢從哪裡來？', '中央會補助。', '而且我們有預算，你才說錯了。', '你沒有回答預算多少？', '預算是一百億。', '我的對手說錯了。', '我沒有說錯。', '謝謝大家今天的收看。'];
const speakers = ['mod', 'c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c2', 'c1'];
const units: Sentence[] = texts.map((text, idx) => ({ id: `s${idx}`, idx, speaker: speakers[idx], start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
const lab = (speechAct: string): Label => ({ function: 'acclaim', topic: 'policy', speechAct, functionConfidence: 0.9, topicConfidence: 0.9 }) as unknown as Label;

let puts: { edits?: Record<string, { points?: string[]; title?: string; repliesTo?: string; answered?: string }> }[] = [];
let target: HTMLElement;
let c: ReturnType<typeof mount> | null = null;
const seek = vi.fn();

beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  puts = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { method: string; body: string }) => {
    if (init?.method === 'PUT') puts.push(JSON.parse(init.body));
    return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  app.runId = 'r1';
  app.candidates = [{ id: 'c1', number: 1, name: '林志明' }, { id: 'c2', number: 2, name: '陳美玲' }] as typeof app.candidates;
  app.sections = [{ from: 0, to: 5, kind: 'cross' }];
  app.config = { labels: { answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, section: SECTION_LABELS } } as unknown as typeof app.config;
  app.sentences = units;
  app.labels.clear();
  for (const u of units) if (u.speaker !== 'mod') app.labels.set(u.id, lab(['s1', 's4'].includes(u.id) ? 'question' : 'assertion'));
  app.overrides.clear();
  app.edits.clear();
  app.hostActs.clear();
  app.hostActs.set('s0', { act: 'question' });
  app.replies.clear();
  for (const [k, v] of Object.entries({ s1: null, s2: 's1', s3: 's1', s4: 's2', s5: 's4', s6: null, s7: 's6', s8: null })) app.replies.set(k, v);
  app.judgments.clear();
  app.judgments.set('s1:c2', { answered: 'none', nonReply: 'political_point' });
  app.points = [{ id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2', 's3', 's4', 's5'] }, { id: 'p2', title: '誰說錯了', units: ['s3', 's6', 's7'] }];
  app.seek = seek as never;
  seek.mockClear();
  target = document.createElement('div');
  document.body.append(target);
  c = mount(PointsTab, { target });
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
const rowIds = () => all('#point-tree [data-point-unit]').map((r) => r.dataset.pointUnit);
const check = (unit: string, point: string) => {
  if (!q(`[data-point-list="${unit}"]`)) click(`[data-point-picker="${unit}"]`);
  click(`[data-point-list="${unit}"] [data-point-check="${point}"]`);
};
const saved = async () => {
  await app.flushOverrides();
  return puts.at(-1)!.edits!;
};

test('the list has every point with its number, title, size and verdicts, then the units in no point; the first point is selected', () => {
  expect(all('[data-point-row]').map((r) => r.dataset.pointRow)).toEqual(['p1', 'p2', 'none']);
  expect(q('[data-point-row="p1"]').textContent).toContain('捷運的經費');
  expect(q('[data-point-row="p1"]').textContent).toContain('6 段');
  expect(q('[data-point-row="p1"]').getAttribute('aria-label')).toContain('沒有回答 1');
  expect(q('[data-point-row="none"]').textContent).toContain('不在討論點的單位');
  expect(q('[data-point-row="none"]').textContent).toContain('1 段');
  expect(q('[data-point-row="p1"]').getAttribute('aria-current')).toBe('true');
  expect((q('#point-title') as HTMLInputElement).value).toBe('捷運的經費');
  expect(q('#points-hint').textContent).toBe('每個討論點只談一件事，一個單位可以屬於多個討論點。放錯的單位用右邊的「討論點」勾選或取消。');
  expect(q('#verdict-legend').textContent).toContain('隱含：沒有直接說，但從內容可推出答案');
});

test('the selected point is a tree: role tag, speaker, time and the whole text on each row; the time plays the video', () => {
  expect(rowIds()).toEqual(['s0', 's1', 's2', 's4', 's5', 's3']);
  expect(all('#point-tree [data-point-unit]').map((r) => r.dataset.depth)).toEqual(['0', '0', '1', '2', '3', '1']);
  expect(all('#point-tree .role').map((r) => r.textContent)).toEqual(['問', '問', '答', '追問', '答', '答']);
  const row = q('[data-point-unit="s3"]');
  expect(row.textContent).toContain('陳美玲');
  expect(row.querySelector('.pu-text')!.textContent).toBe('而且我們有預算，你才說錯了。');
  (row.querySelector('.ts') as HTMLElement).click();
  expect(seek).toHaveBeenCalledWith(90);
  click('[data-point-row="p2"]');
  expect(q('[data-point-row="p2"]').getAttribute('aria-current')).toBe('true');
  expect(rowIds()).toEqual(['s3', 's6', 's7']); // s3 回應的 s1 不在這個討論點：最上層
  expect(all('#point-tree .role').map((r) => r.textContent)).toEqual(['發言', '發言', '反駁']);
});

test('the checklist of a row: the count, the checked points, and a second point is saved as the whole list', async () => {
  expect(q('[data-point-picker="s3"]').textContent).toContain('討論點 2');
  expect(q('[data-point-picker="s2"]').textContent).toContain('討論點 1');
  click('[data-point-picker="s2"]');
  expect(q('[data-point-picker="s2"]').getAttribute('aria-expanded')).toBe('true');
  const boxes = all('[data-point-list="s2"] input') as HTMLInputElement[];
  expect(boxes.map((b) => [b.dataset.pointCheck, b.checked])).toEqual([['p1', true], ['p2', false]]);
  expect(q('[data-point-list="s2"]').textContent).toContain('1捷運的經費');
  check('s2', 'p2');
  expect(q('[data-point-picker="s2"]').textContent).toContain('討論點 2');
  expect(q('[data-points-edited="s2"]').textContent).toBe('已修改');
  expect(q('#point-undo')).toBeNull(); // 還在這個討論點：不用提示
  expect(await saved()).toEqual({ s2: { points: ['p1', 'p2'] } });
  click('[data-point-row="p2"]');
  expect(rowIds()).toEqual(['s2', 's3', 's6', 's7']);
  // 復原：回到模型的
  click('[data-points-restore="s2"]');
  expect(rowIds()).toEqual(['s3', 's6', 's7']);
  expect(await saved()).toEqual({});
});

test('the checklist works with the keyboard: arrows move, Escape closes and the focus is back on the button', () => {
  const btn = q('[data-point-picker="s2"]');
  btn.click();
  flushSync();
  const boxes = all('[data-point-list="s2"] input');
  boxes[0].focus();
  boxes[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  expect(document.activeElement).toBe(boxes[1]);
  boxes[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  expect(document.activeElement).toBe(boxes[0]);
  boxes[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  flushSync();
  expect(q('[data-point-list="s2"]')).toBeNull();
  expect(document.activeElement).toBe(btn);
  // 點外面也關掉
  btn.click();
  flushSync();
  document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  flushSync();
  expect(q('[data-point-list="s2"]')).toBeNull();
});

test('a unit taken out of the shown point leaves the list; the notice and the moved-out list can put it back', async () => {
  check('s3', 'p1'); // s3 在 p1 和 p2：取消 p1
  expect(rowIds()).toEqual(['s0', 's1', 's2', 's4', 's5']);
  expect(q('#point-undo').textContent).toContain('已把「而且我們有預算，你才說錯了。」移出這個討論點');
  await Promise.resolve();
  flushSync();
  expect(document.activeElement).toBe(q('#point-undo-btn'));
  expect(await saved()).toEqual({ s3: { points: ['p2'] } });
  expect(all('#point-moved [data-moved]').map((r) => r.dataset.moved)).toEqual(['s3']);
  click('[data-point-row="p2"]');
  expect(rowIds()).toContain('s3'); // 另一個討論點還有它
  click('[data-point-row="p1"]');
  expect(q('#point-undo')).toBeNull(); // 換了討論點，提示就收掉；移出的清單還在
  click('#point-moved [data-points-restore="s3"]');
  expect(rowIds()).toEqual(['s0', 's1', 's2', 's4', 's5', 's3']);
  expect(q('#point-moved')).toBeNull();
  // 提示上的復原：回到按之前的樣子
  check('s5', 'p1');
  expect(rowIds()).not.toContain('s5');
  click('#point-undo-btn');
  expect(rowIds()).toContain('s5');
  expect(await saved()).toEqual({});
});

test('units in no point: the list, put one into a point, take every point off a unit', async () => {
  click('[data-point-row="none"]');
  expect(all('#point-loose [data-point-unit]').map((r) => r.dataset.pointUnit)).toEqual(['s8']); // 主持人的單位不列
  expect(q('[data-point-picker="s8"]').textContent).toContain('討論點 0');
  check('s8', 'p2');
  expect(all('#point-loose [data-point-unit]')).toHaveLength(0);
  expect(q('#point-undo').textContent).toContain('放進討論點');
  expect(await saved()).toEqual({ s8: { points: ['p2'] } });
  click('#point-undo-btn');
  expect(all('#point-loose [data-point-unit]').map((r) => r.dataset.pointUnit)).toEqual(['s8']);
  // 一個單位的討論點都取消：到「不在討論點的單位」，標已修改
  click('[data-point-row="p2"]');
  check('s7', 'p2');
  expect(await saved()).toEqual({ s7: { points: [] } });
  click('[data-point-row="none"]');
  expect(all('#point-loose [data-point-unit]').map((r) => r.dataset.pointUnit)).toEqual(['s7', 's8']);
  expect(q('[data-points-edited="s7"]')).not.toBeNull();
  click('[data-points-restore="s7"]');
  expect(all('#point-loose [data-point-unit]').map((r) => r.dataset.pointUnit)).toEqual(['s8']);
});

test('a host question can be taken out of a point and put back', async () => {
  check('s0', 'p1');
  expect(rowIds()).not.toContain('s0');
  expect(await saved()).toEqual({ s0: { points: [] } });
  click('#point-undo-btn');
  expect(rowIds()[0]).toBe('s0');
});

test('the title can be changed and put back; an empty title is the model title', async () => {
  const input = q('#point-title') as HTMLInputElement;
  const type = (v: string) => {
    input.value = v;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  };
  type(' 捷運的錢從哪裡來 ');
  expect(q('[data-point-row="p1"]').textContent).toContain('捷運的錢從哪裡來');
  expect(q('#point-title-edited').textContent).toBe('已修改');
  expect(await saved()).toEqual({ p1: { title: '捷運的錢從哪裡來' } });
  expect(app.points![0].title).toBe('捷運的經費');
  type('');
  expect((q('#point-title') as HTMLInputElement).value).toBe('捷運的經費');
  expect(q('#point-title-edited')).toBeNull();
  type('新標題');
  click('#point-title-restore');
  expect(q('[data-point-row="p1"]').textContent).toContain('捷運的經費');
  expect(await saved()).toEqual({});
});

test('「這不是回應」 on a reply row: the unit stays in the point at the top level, marked, and 復原 puts the link back', async () => {
  expect(all('[data-unlink]').map((b) => b.dataset.unlink)).toEqual(['s2', 's4', 's5', 's3']); // 最上層的沒有
  click('[data-unlink="s4"]');
  expect(await saved()).toEqual({ s4: { repliesTo: 'none' } });
  expect(rowIds()).toEqual(['s0', 's1', 's2', 's3', 's4', 's5']);
  expect(q('[data-point-unit="s4"]').dataset.depth).toBe('0');
  expect(q('[data-point-unit="s4"] .role').textContent).toBe('問'); // s4 是問題；不是問題的會是「發言」
  expect(q('[data-link-edited="s4"]').textContent).toBe('已修改');
  expect(q('[data-unlink="s4"]')).toBeNull();
  click('[data-unlink="s3"]');
  expect(q('[data-point-unit="s3"] .role').textContent).toBe('發言');
  click('[data-restore="s4"]');
  click('[data-restore="s3"]');
  expect(rowIds()).toEqual(['s0', 's1', 's2', 's4', 's5', 's3']);
  expect(await saved()).toEqual({});
});

test('a verdict is a menu on the first answer row: the change is saved and marked, and the menu names the model value', async () => {
  const sel = q('[data-point-unit="s2"] [data-verdict="s1:c2"]') as HTMLSelectElement;
  expect(sel.value).toBe('none');
  sel.value = 'implicit';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(await saved()).toEqual({ 's1:c2': { answered: 'implicit' } });
  expect(q('[data-point-unit="s2"] .vd-ico').textContent).toBe('◐');
  expect(q('[data-verdict-edited="s1:c2"]').textContent).toBe('已修改');
  expect([...(q('[data-verdict="s1:c2"]') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['有回答', '隱含回答', '沒有回答（模型）']);
});

test('an analysis with no points tells the user to do the reply passes again', () => {
  app.points = null;
  flushSync();
  expect(q('#points-none').textContent).toContain('還沒有整理討論點');
  expect(q('#points-redo').textContent).toBe('只重做回應分析');
  expect(q('#point-list')).toBeNull();
});

test('a point with no unit left is still listed, so the user can put the units back', () => {
  app.setPoints('s3', ['p1']);
  app.setPoints('s6', []);
  app.setPoints('s7', []);
  flushSync();
  click('[data-point-row="p2"]');
  expect(q('[data-point-row="p2"]').textContent).toContain('0 段');
  expect(rowIds()).toEqual([]);
  expect(all('#point-moved [data-moved]').map((r) => r.dataset.moved)).toEqual(['s3', 's6', 's7']);
});
