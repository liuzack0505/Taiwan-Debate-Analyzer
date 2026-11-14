// 探索頁的回應鏈：鏈排成樹（縮排、角色標籤、回答判斷在回答那一列）；「這不是回應」存成修正、那一句離開鏈、可以復原；
// 回答判斷可以改；判斷的圖例；全部回應鏈的清單可以直接跳到一條。用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence } from '../../src/lib/shared/types.ts';
import { ANSWERED_LABELS, NON_REPLY_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: ExplorePage } = await import('../../src/lib/components/explore/ExplorePage.svelte');

// 交叉詰問一回合：林志明問（s0），陳美玲答兩句（s1、s2），林志明追問（s3），陳美玲再答（s4）。s5 是另一條鏈（沒分段落的地方，反駁）
const texts = ['請問捷運的錢從哪裡來？', '中央會補助。', '而且我們有預算。', '你沒有回答預算多少？', '預算是一百億。', '我的對手說錯了。', '我沒有說錯。'];
const speakers = ['c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c2'];
const units: Sentence[] = texts.map((text, idx) => ({ id: `s${idx}`, idx, speaker: speakers[idx], start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
const lab = (speechAct: string): Label => ({ function: 'acclaim', topic: 'policy', speechAct, functionConfidence: 0.9, topicConfidence: 0.9 }) as unknown as Label;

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
  for (const u of units) app.labels.set(u.id, lab(['s0', 's3'].includes(u.id) ? 'question' : 'assertion'));
  app.overrides.clear();
  app.edits.clear();
  app.replies.clear();
  for (const [k, v] of Object.entries({ s0: null, s1: 's0', s2: 's0', s3: 's1', s4: 's3', s5: null, s6: 's5' })) app.replies.set(k, v);
  app.judgments.clear();
  app.judgments.set('s0:c2', { answered: 'none', nonReply: 'political_point' });
  app.judgments.set('s3:c2', { answered: 'reply', nonReply: null });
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

test('the chain list jumps to a chain; the chain is a tree with indentation, role tags and the verdict on the answer row', () => {
  // 沒選鏈：全部回應鏈的清單（第一句、幾段、判斷的摘要）
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['s0', 's5']);
  expect(q('[data-chain-row="s0"]').textContent).toContain('5 段');
  expect(q('[data-chain-row="s0"]').getAttribute('aria-label')).toContain('沒有回答 1');
  click('[data-chain-row="s5"]');
  expect(q('#chain-current').dataset.chain).toBe('s5');
  expect(q('#chain-count').textContent).toBe('2 / 2');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  click('[data-chain-row="s0"]');
  expect(q('#chain-current').dataset.chain).toBe('s0');

  // 樹：每一句接在它回應的那一句下面
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4', 's2']);
  expect(all('[data-tree-row]').map((r) => r.dataset.depth)).toEqual(['0', '1', '2', '3', '1']);
  expect(all('[data-tree-row] .role').map((r) => r.textContent)).toEqual(['問', '答', '追問', '答', '答']);
  expect(q('[data-tree-row="s3"]').style.getPropertyValue('--d')).toBe('2');
  // 判斷在回答的那一列（陳美玲第一個回答 s0 的單位 s1；追問 s3 的判斷在 s4）
  expect(q('[data-tree-row="s1"] [data-verdict="s0:c2"]')).not.toBeNull();
  expect((q('[data-verdict="s0:c2"]') as HTMLSelectElement).value).toBe('none');
  expect(q('[data-tree-row="s4"] [data-verdict="s3:c2"]')).not.toBeNull();
  expect(q('[data-tree-row="s2"] [data-verdict]')).toBeNull();
  expect(q('[data-tree-row="s1"] .vd-ico').textContent).toBe('✕');
  // 圖例：三個圖示和「隱含」的說明
  expect(q('#verdict-legend').textContent).toContain('✓有回答');
  expect(q('#verdict-legend').textContent).toContain('◐隱含回答');
  expect(q('#verdict-legend').textContent).toContain('隱含：沒有直接說，但從內容可推出答案');
  // 「這不是回應」只在點了的那一句出現（第一句沒有上層，點了也沒有）；面板說明怎麼用
  expect(q('#chain-edit-hint').textContent).toContain('這不是回應');
  expect(all('[data-unlink]')).toHaveLength(0);
  click('[data-chain-unit="s3"]');
  expect(all('[data-unlink]').map((b) => b.dataset.unlink)).toEqual(['s3']);
  expect(q('[data-unlink="s3"]').getAttribute('aria-label')).toContain('這不是回應');
  click('[data-chain-unit="s0"]');
  expect(all('[data-unlink]')).toHaveLength(0);
});

test('「這不是回應」 saves the correction, the unit leaves the chain and can be put back with 復原 or the undo notice', async () => {
  click('[data-chain-row="s0"]');
  click('[data-chain-unit="s2"]');
  click('[data-unlink="s2"]');
  expect(app.edits.get('s2')).toEqual({ repliesTo: 'none' });
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4']);
  expect(q('#chain-current .size').textContent).toBe('4 段');
  expect(all('[data-removed]').map((r) => r.dataset.removed)).toEqual(['s2']);
  expect(q('[data-removed="s2"] .edit-mark').textContent).toBe('已修改');
  expect(q('#chain-undo').textContent).toContain('移出回應鏈');
  await app.flushOverrides();
  expect(puts.at(-1)!.edits).toEqual({ s2: { repliesTo: 'none' } });

  // 移出清單的「復原」：回到模型的答案，修正拿掉
  click('[data-removed="s2"] [data-restore]');
  expect(app.edits.has('s2')).toBe(false);
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4', 's2']);
  expect(q('#chain-undo')).toBeNull();
  await app.flushOverrides();
  expect(puts.at(-1)!.edits).toEqual({});

  // 一條只有兩句的鏈：移出之後鏈就不在了，回到清單，提示還在，按「復原」回到那條鏈
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  click('[data-chain-row="s5"]');
  click('[data-chain-unit="s6"]');
  click('[data-unlink="s6"]');
  expect(q('#chain-current')).toBeNull();
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['s0']);
  click('#chain-undo-btn');
  expect(app.edits.has('s6')).toBe(false);
  expect(q('#chain-current').dataset.chain).toBe('s5');
  expect(treeIds()).toEqual(['s5', 's6']);
});

test('a link the user changed elsewhere is marked 已修改 and 復原 puts back the model link', () => {
  app.setEdit('s4', { repliesTo: 's1' });
  flushSync();
  click('[data-chain-row="s0"]');
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4', 's2']);
  expect(q('[data-tree-row="s4"]').dataset.depth).toBe('2');
  expect(q('[data-link-edited="s4"]').textContent).toBe('已修改');
  click('[data-tree-row="s4"] [data-restore]');
  expect(app.edits.has('s4')).toBe(false);
  expect(q('[data-tree-row="s4"]').dataset.depth).toBe('3');
});

test('a verdict can be changed: saved as a judgment edit, marked 已修改, the model value is named in the menu', async () => {
  click('[data-chain-row="s0"]');
  const sel = q('[data-verdict="s0:c2"]') as HTMLSelectElement;
  sel.value = 'implicit';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(app.edits.get('s0:c2')).toEqual({ answered: 'implicit' });
  expect(q('[data-verdict-edited="s0:c2"]').textContent).toBe('已修改');
  expect(q('[data-tree-row="s1"] .vd-ico').textContent).toBe('◐');
  expect([...(q('[data-verdict="s0:c2"]') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['有回答', '隱含回答', '沒有回答（模型）']);
  await app.flushOverrides();
  expect(puts.at(-1)!.edits).toEqual({ 's0:c2': { answered: 'implicit' } });
  // 改回模型的答案：修正拿掉
  const again = q('[data-verdict="s0:c2"]') as HTMLSelectElement;
  again.value = 'none';
  again.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(app.edits.has('s0:c2')).toBe(false);
  expect(q('[data-verdict-edited="s0:c2"]')).toBeNull();
});

test('chain members get a mark on the canvas only in the chains mode', () => {
  expect(all('.u.chain').map((u) => u.dataset.unit)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's6']);
  click('[data-mode="attacks"]');
  expect(all('.u.chain')).toHaveLength(0);
});
