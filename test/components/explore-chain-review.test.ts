// 探索頁的討論點（唯讀）：一個討論點是一條鏈，有標題；排成樹（縮排、角色標籤、回答判斷在回答那一列）；
// 沒有任何修改的控制項；跟著第 4 步的修正變。用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence } from '../../src/lib/shared/types.ts';
import { ANSWERED_LABELS, NON_REPLY_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: ExplorePage } = await import('../../src/lib/components/explore/ExplorePage.svelte');

// 交叉詰問一回合：林志明問（s0），陳美玲答兩句（s1、s2），林志明追問（s3），陳美玲再答（s4）。s5、s6 是另一件事（沒分段落的地方，反駁）。
// 討論點 p1：捷運的經費（s0…s4）；p2：誰說錯了（s5、s6，加上也在談這件事的 s2：一個單位在兩個討論點）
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
  app.points = [{ id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2', 's3', 's4'] }, { id: 'p2', title: '誰說錯了', units: ['s2', 's5', 's6'] }];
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

test('the point list jumps to a point; the point is a tree with its title, indentation, role tags and the verdict on the answer row', () => {
  expect(q('[data-mode="chains"]').textContent).toBe('討論點');
  expect(q('#chain-count').textContent).toBe('2 個');
  // 沒選：全部討論點的清單（標題、幾段、判斷的摘要）
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['p1', 'p2']);
  expect(q('[data-chain-row="p1"] .tx').textContent).toBe('捷運的經費');
  expect(q('[data-chain-row="p1"]').textContent).toContain('5 段');
  expect(q('[data-chain-row="p1"]').getAttribute('aria-label')).toContain('沒有回答 1');
  click('[data-chain-row="p2"]');
  expect(q('#chain-current').dataset.chain).toBe('p2');
  expect(q('#chain-name').textContent).toBe('誰說錯了');
  expect(q('#chain-count').textContent).toBe('2 / 2');
  // s2 的上層（s0）不在這個討論點：最上層的「發言」；s6 接在 s5 下面
  expect(treeIds()).toEqual(['s2', 's5', 's6']);
  expect(all('[data-tree-row]').map((r) => r.dataset.depth)).toEqual(['0', '0', '1']);
  expect(all('[data-tree-row] .role').map((r) => r.textContent)).toEqual(['發言', '發言', '反駁']);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  click('[data-chain-row="p1"]');

  // 樹：每一句接在它回應的那一句下面
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4', 's2']);
  expect(all('[data-tree-row]').map((r) => r.dataset.depth)).toEqual(['0', '1', '2', '3', '1']);
  expect(all('[data-tree-row] .role').map((r) => r.textContent)).toEqual(['問', '答', '追問', '答', '答']);
  // 判斷在回答的那一列（陳美玲第一個回答 s0 的單位 s1；追問 s3 的判斷在 s4），是文字不是選單
  expect(q('[data-tree-row="s1"] [data-verdict-key="s0:c2"]').textContent).toContain('沒有回答');
  expect(q('[data-tree-row="s4"] [data-verdict-key="s3:c2"]').textContent).toContain('有回答');
  expect(q('[data-tree-row="s2"] [data-verdict-key]')).toBeNull();
  expect(q('#verdict-legend').textContent).toContain('隱含：沒有直接說，但從內容可推出答案');
});

test('the page is read-only: no control or link that changes a link, a point or a verdict, and nothing is saved', async () => {
  click('[data-chain-row="p1"]');
  click('[data-chain-unit="s3"]');
  expect(all('#explore select, [data-unlink], [data-restore], [data-point-picker], #chain-edit-hint, #chain-undo, .edit-mark, #chain-body a')).toHaveLength(0);
  await app.flushOverrides();
  expect(puts).toHaveLength(0);
});

test('the points follow the corrections made in step 4: a moved unit, a new title, a removed link and a changed verdict', () => {
  app.setPoints('s2', ['p2']);
  app.setPointTitle('p1', '捷運的錢從哪裡來');
  app.setEdit('s3', { repliesTo: 'none' });
  app.setJudgment('s0:c2', { answered: 'implicit' });
  flushSync();
  expect(q('[data-chain-row="p1"] .tx').textContent).toBe('捷運的錢從哪裡來');
  click('[data-chain-row="p1"]');
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4']);
  expect(all('[data-tree-row]').map((r) => r.dataset.depth)).toEqual(['0', '1', '0', '1']);
  expect(q('[data-tree-row="s1"] [data-verdict-key="s0:c2"]').textContent).toContain('隱含回答');
  // 一個討論點只剩一個單位就不列出來
  app.setPoints('s5', []);
  app.setPoints('s2', []);
  flushSync();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['p1']);
});

test('units of a point get a mark on the canvas only in the points mode', () => {
  expect(all('.u.chain').map((u) => u.dataset.unit)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's6']);
  click('[data-mode="attacks"]');
  expect(all('.u.chain')).toHaveLength(0);
});

test('an analysis with no points says so', () => {
  app.points = null;
  flushSync();
  expect(q('#chains-none').textContent).toContain('沒有整理討論點');
  expect(all('.u.chain')).toHaveLength(0);
});
