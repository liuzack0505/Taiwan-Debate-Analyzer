// 探索頁的討論點（唯讀）：一個討論點是一條討論線，有標題；面板裡排成樹（縮排、標籤）；
// 沒有任何修改的控制項。用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence, UnitLink } from '../../src/lib/shared/types.ts';
import { ANSWERED_LABELS, NON_REPLY_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: ExplorePage } = await import('../../src/lib/components/explore/ExplorePage.svelte');

// 林志明問（s0），陳美玲答兩句（s1、s2），林志明質疑第一句（s3），陳美玲再答（s4：回應 s3，也回應 s0，有兩個上層）。
// s5 是林志明的攻擊，s6 回應它。s7 是沒有人回答的問題（一開始不在討論點裡）。
// 討論點 p1：捷運的經費（s0…s4）；p2：誰說錯了（s5、s6）
const texts = ['請問捷運的錢從哪裡來？', '中央會補助。', '而且我們有預算。', '你沒有回答預算多少？', '預算是一百億。', '我的對手說錯了。', '我沒有說錯。', '最後，你要不要道歉？'];
const speakers = ['c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c2', 'c1'];
const units: Sentence[] = texts.map((text, idx) => ({ id: `s${idx}`, idx, speaker: speakers[idx], start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
const lab = (): Label => ({ function: 'acclaim', topic: 'policy', functionConfidence: 0.9, topicConfidence: 0.9 }) as unknown as Label;
const re = (...to: string[]): UnitLink => ({ replies: to.map((unit) => ({ unit, spans: [] })) });
const links: Record<string, UnitLink> = { s0: { asks: true }, s1: re('s0'), s2: re('s0'), s3: re('s1'), s4: re('s3', 's0'), s5: {}, s6: re('s5'), s7: { asks: true } };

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
  for (const u of units) app.labels.set(u.id, lab());
  app.overrides.clear();
  app.edits.clear();
  app.links.clear();
  for (const [k, v] of Object.entries(links)) app.links.set(k, v);
  app.reactions.clear();
  app.reactions.set('s3', { kind: 'challenges' });
  app.points = [{ id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2', 's3', 's4'] }, { id: 'p2', title: '誰說錯了', units: ['s5', 's6'] }];
  app.judgments.clear();
  app.judgments.set('s0:c2', { answered: 'none', nonReply: 'political_point' });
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

test('the point list jumps to a point; the point is a tree with its title, indentation and tags, and no verdict on the rows', () => {
  expect(q('[data-mode="chains"]').textContent).toBe('討論點');
  expect(q('#chain-count').textContent).toBe('2 個');
  // 沒選：全部討論點的清單（標題、幾段、判斷的摘要）
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['p1', 'p2']);
  expect(q('[data-chain-row="p1"] .tx').textContent).toBe('捷運的經費');
  expect(q('[data-chain-row="p1"]').textContent).toContain('5 段');
  expect(q('[data-chain-row="p1"]').getAttribute('aria-label')).not.toContain('沒有回答'); // 清單的列上沒有回答判斷
  click('[data-chain-row="p2"]');
  expect(q('#chain-current').dataset.chain).toBe('p2');
  expect(q('#chain-name').textContent).toBe('誰說錯了');
  expect(q('#chain-count').textContent).toBe('2 / 2');
  // 被回應的那一句是攻擊，在最上層；s6 接在它下面
  expect(treeIds()).toEqual(['s5', 's6']);
  expect(all('[data-tree-row]').map((r) => r.dataset.depth)).toEqual(['0', '1']);
  expect(q('[data-tree-row] .role')).toBeNull();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  click('[data-chain-row="p1"]');

  // 樹：每一句接在它回應的那一句下面；有兩個上層的 s4 只列一次，接在第一個（s3）下面
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4', 's2']);
  expect(all('[data-tree-row]').map((r) => r.dataset.depth)).toEqual(['0', '1', '2', '3', '1']);
  expect(q('[data-tree-row] .role')).toBeNull();
  // 判斷不在樹的列上（在卡片的摘要和連線的卡片），樹裡沒有判斷的標籤
  expect(all('[data-tree-row] [data-verdict-key]').length).toBe(0);
  expect(q('#chain-body .vd-sum, #chain-body .vd-ico, #verdict-legend')).toBeNull(); // 面板裡沒有任何回答判斷
});

test('the page is read-only: no control or link that changes a link, a point or a verdict, and nothing is saved', async () => {
  click('[data-chain-row="p1"]');
  click('[data-chain-unit="s3"]');
  expect(all('#explore select, [data-unlink], [data-restore], [data-point-picker], #chain-edit-hint, #chain-undo, .edit-mark, #chain-body a')).toHaveLength(0);
  await app.flushOverrides();
  expect(puts).toHaveLength(0);
});

test('a verdict changed in step 4 does not change the tree; a point with one unit (a question nobody answered) is listed', () => {
  app.setJudgment('s0:c2', { answered: 'implicit' });
  app.points = [...app.points!, { id: 'p3', title: '沒人回答的問題', units: ['s7'] }];
  flushSync();
  expect(all('[data-chain-row]').map((r) => r.dataset.chainRow)).toEqual(['p1', 'p2', 'p3']);
  click('[data-chain-row="p3"]');
  expect(treeIds()).toEqual(['s7']);
  expect(q('[data-tree-row] .role')).toBeNull();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  click('[data-chain-row="p1"]');
  expect(treeIds()).toEqual(['s0', 's1', 's3', 's4', 's2']);
  expect(all('[data-tree-row] [data-verdict-key]').length).toBe(0);
  expect(q('#chain-body .vd-sum, #chain-body .vd-ico, #verdict-legend')).toBeNull();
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
