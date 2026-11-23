// 第 4 步的「討論點」分頁：清單、選一個討論點看它的圖（TrackGraph：方塊是單位，同一輪回應同一些話的單位疊成一疊，一疊對一疊一條線，虛線是鋪陳；標籤、反應的種類）、
// 滑鼠移到線上標出被回應的那幾句、長的單位先收成三行、回答判斷的選單（在問題的方塊）、「回頭提」的按鈕（到別的討論點的那個單位）、說明和圖例、沒有討論點時的提示。
// 連線是唯讀的：沒有勾選單、標題欄、「這不是回應」。用真的 app 狀態，fetch 換成假的
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Label, Sentence, UnitLink } from '../../src/lib/shared/types.ts';
import { ANSWERED_LABELS, NON_REPLY_LABELS, REACTION_LABELS, SECTION_LABELS } from '../../src/lib/shared/labels.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: PointsTab } = await import('../../src/lib/components/PointsTab.svelte');

// 主持人問（s0，沒有人回應）。林志明問兩件事（s1），陳美玲答第一件（s2，回應 s1 的第一句）、再說一句（s3，回應整個 s1），
// 林志明追問（s4，對 s2 的反應），陳美玲再答（s5：回應 s4，也回應 s1 的第二句，所以有兩個上層）。
// 另一條線：林志明先鋪陳（s6）、攻擊（s7），陳美玲回應（s8）。s9 沒有連線
const texts = ['請問兩位捷運怎麼蓋？', '請問捷運的錢從哪裡來？預算又是多少？', '中央會補助。', '而且我們有預算，你才說錯了。', '你沒有回答預算多少？', '預算是一百億。', '先說一件事。', '我的對手說錯了。', '我沒有說錯。', '謝謝大家今天的收看。'];
const speakers = ['mod', 'c1', 'c2', 'c2', 'c1', 'c2', 'c1', 'c1', 'c2', 'c1'];
const units: Sentence[] = texts.map((text, idx) => ({ id: `s${idx}`, idx, speaker: speakers[idx], start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
const lab = (): Label => ({ function: 'acclaim', topic: 'policy', functionConfidence: 0.9, topicConfidence: 0.9 }) as unknown as Label;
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
  app.config = { labels: { answered: ANSWERED_LABELS, nonReply: NON_REPLY_LABELS, reaction: REACTION_LABELS, section: SECTION_LABELS } } as unknown as typeof app.config;
  app.sentences = units;
  app.labels.clear();
  for (const u of units) if (u.speaker !== 'mod') app.labels.set(u.id, lab());
  app.overrides.clear();
  app.edits.clear();
  app.links.clear();
  for (const [k, v] of Object.entries(links)) app.links.set(k, v);
  app.reactions.clear();
  app.reactions.set('s4', { kind: 'challenges' });
  app.judgments.clear();
  app.judgments.set('s1:c2', { answered: 'none', nonReply: 'political_point' });
  app.points = [{ id: 'p1', title: '捷運怎麼蓋', units: ['s0'] }, { id: 'p2', title: '捷運的經費', units: ['s1', 's2', 's3', 's4', 's5'] }, { id: 'p3', title: '誰說錯了', units: ['s6', 's7', 's8'] }];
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
const rowIds = () => all('#track-graph [data-point-unit]').map((r) => r.dataset.pointUnit);
const node = (id: string) => q(`#track-graph [data-point-unit="${id}"]`);
const line = (key: string) => target.querySelector<SVGPathElement>(`#track-graph path.tg-hit[data-edge="${key}"]`)!;
// pointerenter、focus 不會往上傳：直接送到那個元素
const fire = (el: Element, type: string) => {
  el.dispatchEvent(new Event(type));
  flushSync();
};
const marked = () => all('#track-graph mark[data-answered-span]').map((m) => [m.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, m.textContent]);
const dimmed = () => all('#track-graph [data-point-unit].dim').map((r) => r.dataset.pointUnit);
const px = (el: HTMLElement, k: 'left' | 'top') => parseFloat(el.style[k]);
// 線上的說明：[線, 文字（不含圖示）]
const tags = () => all('#track-graph [data-edge-tag]').map((t) => [t.dataset.edgeTag, t.textContent!.replace(t.querySelector('.vd-ico')?.textContent ?? '', '').trim()]);
// 換成另一場：單位（[講者, 文字]，每個 30 秒）、連線、討論點、判斷
function load(spec: [string, string][], ln: Record<string, UnitLink>, points: { id: string; title: string; units: string[] }[], judgments: Record<string, { answered: string; nonReply: string | null }> = {}) {
  app.sentences = spec.map(([speaker, text], idx) => ({ id: `s${idx}`, idx, speaker, start: idx * 30, end: idx * 30 + 20, text, cue: idx }));
  app.links.clear();
  for (const [k, v] of Object.entries(ln)) app.links.set(k, v);
  app.reactions.clear();
  app.judgments.clear();
  for (const [k, v] of Object.entries(judgments)) app.judgments.set(k, v as never);
  app.points = points;
  flushSync();
}
const saved = async () => {
  await app.flushOverrides();
  return puts.at(-1)!.edits!;
};

test('the list has every point with its number, title, size and verdicts; the first point is selected', () => {
  expect(all('[data-point-row]').map((r) => r.dataset.pointRow)).toEqual(['p1', 'p2', 'p3']);
  expect(q('[data-point-row="p2"]').textContent).toContain('捷運的經費');
  expect(q('[data-point-row="p2"]').textContent).toContain('5 段');
  expect(q('[data-point-row="p2"]').getAttribute('aria-label')).toContain('沒有回答 1');
  expect(q('[data-point-row="p1"]').getAttribute('aria-current')).toBe('true');
  expect(q('#point-title').textContent).toBe('捷運怎麼蓋');
  expect(q('#track-graph').dataset.track).toBe('p1');
  expect(rowIds()).toEqual(['s0']); // 沒有人回應的問題：只有問題，沒有線
  expect(all('#track-graph path').filter((p) => !p.closest('marker')).length).toBe(0);
  expect(q('#points-hint').textContent).toBe('每個討論點是一件被爭論的事：誰提出來、對方怎麼回、後來怎麼追問。一個方塊是一段話，一條線是一個回應；把滑鼠移到線上，被回應的那幾句會標出來。');
  expect(q('#verdict-legend').textContent).toContain('隱含：沒有直接說，但從內容可推出答案');
});

test('the selected point is a graph: a node for each unit with its tag, speaker, time and whole text; a reaction shows its kind; the time plays the video', () => {
  click('[data-point-row="p2"]');
  expect(q('[data-point-row="p2"]').getAttribute('aria-current')).toBe('true');
  expect(q('#track-graph').dataset.track).toBe('p2');
  expect(rowIds()).toEqual(['s1', 's2', 's3', 's4', 's5']);
  expect(all('#track-graph [data-point-unit]').map((r) => r.tagName)).toEqual(Array(5).fill('ARTICLE'));
  expect(all('#track-graph [data-point-unit]').map((r) => r.dataset.layer)).toEqual(['0', '1', '1', '2', '3']);
  expect(q('#track-graph .role')).toBeNull(); // 方塊上沒有角色的標籤
  expect(all('#track-graph .reaction').map((r) => [r.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, r.textContent])).toEqual([['s4', '質疑回答']]);
  expect(target.querySelector('#point-tree, [data-depth]')).toBeNull(); // 沒有縮排的樹了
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
  expect(px(b, 'top')).toBeGreaterThan(px(a, 'top')); // 依時間由上到下
  expect(px(a, 'top')).toBeGreaterThan(px(top, 'top'));
  // 兩個單位以上的一疊後面有一塊底；只有一個單位的沒有
  expect(all('#track-graph .tg-stack').map((x) => x.dataset.stack)).toEqual(['s2']);
  expect([px(q('.tg-stack'), 'left'), px(q('.tg-stack'), 'top')]).toEqual([px(a, 'left') - 6, px(a, 'top') - 6]);
  // 一疊對一疊只有一條線：它代表兩個回應，句數是全部回應的
  expect(line('s2>s1')).not.toBeNull();
  expect(line('s3>s1')).toBeNull();
  expect(line('s2>s1').dataset.spans).toBe('1');
  expect(line('s2>s1').getAttribute('aria-label')).toBe('陳美玲回應林志明的 1 句話');
  expect(line('s4>s2').getAttribute('aria-label')).toBe('林志明回應陳美玲'); // 回應整個單位
});

test('units of different turns that reply to one unit are side by side one layer below it, each with its own line', () => {
  app.links.set('s5', { replies: [re('s1', [11, 18])] });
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
  expect(all('#track-graph path.tg-hit').map((p) => [p.dataset.edge, p.dataset.spans])).toEqual([['s2>s1', '1'], ['s4>s2', '0'], ['s5>s4', '0'], ['s5>s1', '1']]);
  expect(all('#track-graph [data-point-unit="s5"]').length).toBe(1);
  expect(node('s5').dataset.layer).toBe('3');
  expect(px(node('s5'), 'top')).toBeGreaterThan(px(node('s4'), 'top'));
  // 線上的說明：回答的判斷（那條線在回答的問題的），或反應的種類；沒有判斷的線沒有。一條線代表的兩個回應判斷一樣：只寫一次
  expect(tags()).toEqual([['s2>s1', '沒有回答'], ['s4>s2', '質疑回答'], ['s5>s1', '沒有回答']]);
  // 滑鼠在這個方塊上：往上的兩條線都標出來
  fire(node('s5'), 'pointerenter');
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  expect(dimmed()).toEqual(['s2', 's3']);
  expect(all('#track-graph path.tg-line.on').length).toBe(2);
  fire(node('s5'), 'pointerleave');
  expect([marked(), dimmed()]).toEqual([[], []]);
});

test('hovering or focusing a line marks the answered sentences in the upper node and dims the nodes that are not on it', () => {
  click('[data-point-row="p2"]');
  expect([marked(), dimmed()]).toEqual([[], []]);
  // 這條線代表 s2、s3 兩個回應：兩個都不變淡；標出來的是它們回應的句子
  fire(line('s2>s1'), 'pointerenter');
  expect(marked()).toEqual([['s1', '請問捷運的錢從哪裡來？']]);
  expect(node('s1').querySelector('.tg-text')!.textContent).toBe(texts[1]); // 短的單位：文字沒有變
  expect(dimmed()).toEqual(['s4', 's5']);
  expect(all('#track-graph path.tg-line.on').length).toBe(1);
  expect(all('#track-graph [data-edge-tag].on').map((t) => t.dataset.edgeTag)).toEqual(['s2>s1']);
  fire(line('s2>s1'), 'pointerleave');
  expect([marked(), dimmed()]).toEqual([[], []]);
  // 滑鼠在一疊裡的一個方塊上：只有它自己的回應，同一疊的另一個變淡
  fire(node('s3'), 'pointerenter');
  expect(marked()).toEqual([]); // s3 回應整個單位：沒有句子可以標
  expect(dimmed()).toEqual(['s2', 's4', 's5']);
  expect(all('#track-graph path.tg-line.on').length).toBe(1);
  fire(node('s3'), 'pointerleave');
  // 同一個單位的另一句
  fire(line('s5>s1'), 'pointerenter');
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  expect(dimmed()).toEqual(['s2', 's3', 's4']);
  fire(line('s5>s1'), 'pointerleave');
  // 回應整個單位的線：沒有句子可以標，其他的方塊還是變淡（上面那一疊裡沒有被回應的單位也是）
  fire(line('s4>s2'), 'pointerenter');
  expect(marked()).toEqual([]);
  expect(dimmed()).toEqual(['s1', 's3', 's5']);
  fire(line('s4>s2'), 'pointerleave');
  // 鍵盤：線可以聚焦
  expect(line('s5>s1').getAttribute('tabindex')).toBe('0');
  fire(line('s5>s1'), 'focus');
  expect(marked()).toEqual([['s1', '預算又是多少？']]);
  fire(line('s5>s1'), 'blur');
  expect([marked(), dimmed()]).toEqual([[], []]);
});

test('a lead-in of the same turn is in one stack with its unit, above it, with no line between them', () => {
  click('[data-point-row="p3"]');
  expect(rowIds()).toEqual(['s6', 's7', 's8']);
  expect(all('#track-graph [data-point-unit]').map((r) => [r.dataset.layer, r.dataset.stackOf])).toEqual([['0', 's6'], ['0', 's6'], ['1', 's8']]);
  expect(all('#track-graph .tg-stack').map((x) => x.dataset.stack)).toEqual(['s6']);
  const lines = all('#track-graph path.tg-line');
  expect(lines.length).toBe(1); // 鋪陳和它的單位疊在一起，不用線
  expect(lines.filter((l) => l.classList.contains('setup')).length).toBe(0);
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s8>s6']); // 線的名字用那一疊的編號
  expect(line('s8>s6').getAttribute('aria-label')).toBe('陳美玲回應林志明');
  expect(px(node('s6'), 'top')).toBeLessThan(px(node('s7'), 'top'));
  expect(px(node('s6'), 'left')).toBe(px(node('s7'), 'left'));
  expect(px(node('s8'), 'top')).toBeGreaterThan(px(node('s7'), 'top'));
  expect(all('#track-graph [data-edge-tag]')).toEqual([]); // 攻擊沒有回答的判斷
  fire(line('s8>s6'), 'pointerenter');
  expect(dimmed()).toEqual(['s6']); // 被回應的是 s7，不是它的鋪陳
});

test('a lead-in that is not in the stack of its unit is a node above it, joined by a dashed line that is not a reply line', () => {
  // s6 自己回應了 s5，所以和 s7 不是一疊
  app.links.set('s6', { setup: 's7', replies: [re('s5')] });
  app.points = [{ id: 'p1', title: '誰說錯了', units: ['s5', 's6', 's7', 's8'] }];
  flushSync();
  expect(all('#track-graph [data-point-unit]').map((r) => [r.dataset.pointUnit, r.dataset.layer, r.dataset.stackOf])).toEqual([['s5', '0', 's5'], ['s6', '1', 's6'], ['s7', '2', 's7'], ['s8', '3', 's8']]);
  expect(all('#track-graph .tg-stack')).toEqual([]);
  const lines = all('#track-graph path.tg-line');
  expect(lines.length).toBe(3);
  expect(lines.map((l) => l.classList.contains('setup'))).toEqual([false, false, true]);
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s6>s5', 's8>s7']); // 鋪陳的線不能指
  expect(px(node('s6'), 'top')).toBeLessThan(px(node('s7'), 'top'));
  expect(px(node('s6'), 'left')).toBe(px(node('s7'), 'left'));
  fire(line('s8>s7'), 'pointerenter');
  expect(dimmed()).toEqual(['s5', 's6']);
});

test('a line between two stacks that stands for replies with different verdicts shows each verdict once', () => {
  // 林志明一輪問兩題（一疊），陳美玲一段話回答兩題：一條線，兩個判斷；判斷的選單各自在它的問題的方塊
  load(
    [['c1', '捷運的錢從哪裡來？'], ['c1', '預算又是多少？'], ['c2', '中央會補助，預算是一百億。']],
    { s0: { asks: true }, s1: { asks: true }, s2: { replies: [re('s0', [0, 5]), re('s1', [0, 3], [3, 7])] } },
    [{ id: 'p1', title: '捷運的經費', units: ['s0', 's1', 's2'] }],
    { 's0:c2': { answered: 'reply', nonReply: null }, 's1:c2': { answered: 'none', nonReply: 'political_point' } },
  );
  expect(all('#track-graph [data-point-unit]').map((r) => [r.dataset.pointUnit, r.dataset.stackOf, r.dataset.layer])).toEqual([['s0', 's0', '0'], ['s1', 's0', '0'], ['s2', 's2', '1']]);
  expect(all('#track-graph path.tg-hit').map((p) => [p.dataset.edge, p.dataset.spans])).toEqual([['s2>s0', '3']]);
  expect(line('s2>s0').getAttribute('aria-label')).toBe('陳美玲回應林志明的 3 句話');
  const tag = q('#track-graph [data-edge-tag="s2>s0"]');
  expect([...tag.querySelectorAll<HTMLElement>('.vd-ico')].map((i) => i.dataset.answered)).toEqual(['reply', 'none']);
  expect(tag.querySelectorAll('.sep').length).toBe(1);
  expect(tag.textContent!.replace(/\s+/g, '')).toMatch(/^.?有回答·.?沒有回答$/);
  expect(all('#point-detail select').map((e) => [e.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, e.dataset.verdict])).toEqual([['s0', 's0:c2'], ['s1', 's1:c2']]);
  expect(node('s2').querySelector('.tg-foot')).toBeNull();
  // 滑鼠在線上：兩題被回應的句子都標出來
  fire(line('s2>s0'), 'pointerenter');
  expect(marked()).toEqual([['s0', '捷運的錢從'], ['s1', '預算又是多少？']]);
  expect(dimmed()).toEqual([]);
});

const LEAD = '這是一段很長的開場白，'.repeat(6); // 66 個字
test('a unit of more than 62 characters shows three lines with a 全文 button that opens and closes it; a shorter unit has no button', () => {
  load(
    [['c1', `${LEAD}請問預算多少？`], ['c2', '一'.repeat(62)], ['c2', '二'.repeat(63)]],
    { s0: { asks: true }, s1: { replies: [re('s0')] }, s2: { replies: [re('s0')] } },
    [{ id: 'p1', title: '預算', units: ['s0', 's1', 's2'] }],
  );
  expect(all('#track-graph [data-more]').map((b) => [b.dataset.more, b.tagName, b.textContent, b.getAttribute('aria-expanded')])).toEqual([['s0', 'BUTTON', '全文', 'false'], ['s2', 'BUTTON', '全文', 'false']]);
  expect(all('#track-graph p.tg-text.clamp').map((x) => x.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit)).toEqual(['s0', 's2']);
  expect(node('s1').querySelector('.tg-more')).toBeNull(); // 剛好 62 個字：不收
  const text = (id: string) => node(id).querySelector('.tg-text')!;
  expect(text('s0').textContent).toBe(`${LEAD}請問預算多少？`); // 收著的時候文字還是全部（用三行的樣式截）
  click('[data-more="s0"]');
  expect([text('s0').classList.contains('clamp'), q('[data-more="s0"]').textContent, q('[data-more="s0"]').getAttribute('aria-expanded')]).toEqual([false, '收起', 'true']);
  expect(text('s2').classList.contains('clamp')).toBe(true); // 每個方塊各自打開
  click('[data-more="s0"]');
  expect([text('s0').classList.contains('clamp'), q('[data-more="s0"]').textContent, q('[data-more="s0"]').getAttribute('aria-expanded')]).toEqual([true, '全文', 'false']);
});

test('a collapsed unit with marked sentences starts at the first of them after a 「…」; opened, it shows the whole text with the same marks', () => {
  const full = `${LEAD}請問預算多少？錢從哪裡來？`;
  load(
    [['c1', full], ['c2', '預算是一百億。'], ['c1', '那錢呢？'], ['c2', '中央會補助。']],
    { s0: { asks: true }, s1: { replies: [re('s0', [66, 73])] }, s2: { replies: [re('s1')] }, s3: { replies: [re('s0', [73, 79])] } },
    [{ id: 'p1', title: '預算', units: ['s0', 's1', 's2', 's3'] }],
  );
  const text = () => node('s0').querySelector('.tg-text')!.textContent;
  expect(text()).toBe(full);
  fire(line('s1>s0'), 'pointerenter');
  expect(text()).toBe('…請問預算多少？錢從哪裡來？');
  expect(marked()).toEqual([['s0', '請問預算多少？']]);
  fire(line('s1>s0'), 'pointerleave');
  expect(text()).toBe(full);
  fire(line('s3>s0'), 'pointerenter');
  expect(text()).toBe('…錢從哪裡來？');
  expect(marked()).toEqual([['s0', '錢從哪裡來？']]);
  // 打開之後：全文，標記在原來的位置
  click('[data-more="s0"]');
  expect(text()).toBe(full);
  expect(marked()).toEqual([['s0', '錢從哪裡來？']]);
  fire(line('s3>s0'), 'pointerleave');
  // 一句從頭開始的話被標出來：沒有「…」
  app.links.set('s1', { replies: [re('s0', [0, 11])] });
  flushSync();
  click('[data-more="s0"]');
  fire(line('s1>s0'), 'pointerenter');
  expect(text()).toBe(full);
  expect(marked()).toEqual([['s0', '這是一段很長的開場白，']]);
});

test('the structure is read-only: no checklist of points, no title field, no 「這不是回應」, no restore button', () => {
  click('[data-point-row="p2"]');
  expect(target.querySelectorAll('[data-point-picker], [data-point-list], [data-unlink], [data-restore], [data-points-restore], input, #point-moved, #point-loose').length).toBe(0);
  expect(q('#point-title').tagName).toBe('H3');
  expect(all('#point-detail select').map((e) => e.dataset.verdict)).toEqual(['s1:c2']); // 只有回答判斷可以改
  expect(puts).toEqual([]);
});

test('a verdict is a menu on the node of its question, not of the response: the change is saved and marked, and the menu names the model value', async () => {
  click('[data-point-row="p2"]');
  expect(node('s2').querySelector('[data-verdict], .tg-foot')).toBeNull(); // 不在第一個回應的方塊
  const sel = q('[data-point-unit="s1"] [data-verdict="s1:c2"]') as HTMLSelectElement;
  expect(sel.closest('.tg-foot')).not.toBeNull();
  expect(sel.value).toBe('none');
  expect(sel.getAttribute('aria-label')).toBe('陳美玲有沒有回答這個問題');
  sel.value = 'implicit';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(await saved()).toEqual({ 's1:c2': { answered: 'implicit' } });
  expect(q('[data-point-unit="s1"] .vd-ico').textContent).toBe('◐');
  expect(q('[data-point-unit="s1"] [data-verdict-edited="s1:c2"]').textContent).toBe('已修改');
  expect([...(q('[data-verdict="s1:c2"]') as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['有回答', '隱含回答', '沒有回答（模型）']);
  expect(tags()[0]).toEqual(['s2>s1', '隱含回答']); // 線上的說明跟著改
});

test('each judged question has its own verdicts: a follow-up question that is judged gets a menu on its node too', () => {
  app.judgments.set('s4:c2', { answered: 'reply', nonReply: null });
  flushSync();
  click('[data-point-row="p2"]');
  expect(all('#point-detail select').map((e) => [e.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, e.dataset.verdict, (e as HTMLSelectElement).value])).toEqual([['s1', 's1:c2', 'none'], ['s4', 's4:c2', 'reply']]);
  expect(tags()).toEqual([['s2>s1', '沒有回答'], ['s4>s2', '質疑回答'], ['s5>s4', '有回答'], ['s5>s1', '沒有回答']]);
  expect(q('[data-point-row="p2"]').getAttribute('aria-label')).toContain('有回答 1、沒有回答 1');
});

test('a unit that replies to a unit of another point has a 回頭提 button with the title and the time; the button opens that point and marks the unit; a row of the list clears the mark', async () => {
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    scrolled.push(this.dataset.pointUnit ?? '');
  };
  app.points = [{ id: 'p1', title: '捷運怎麼蓋', units: ['s0'] }, { id: 'p2', title: '捷運的經費', units: ['s1', 's2', 's3'] }, { id: 'p3', title: '預算多少', units: ['s4', 's5'] }];
  flushSync();
  // p2 的單位後來被 p3 回應（不是回頭提）：沒有按鈕
  click('[data-point-row="p2"]');
  expect(all('#track-graph .tg-ref')).toEqual([]);
  expect(all('#track-graph .arrived')).toEqual([]);
  click('[data-point-row="p3"]');
  expect(all('#track-graph .tg-ref').map((b) => [b.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, b.tagName, b.dataset.ref, b.dataset.refPoint, b.dataset.back, (b as HTMLButtonElement).disabled])).toEqual([
    ['s4', 'BUTTON', 's2', 'p2', 'true', false],
    ['s5', 'BUTTON', 's1', 'p2', 'true', false],
  ]);
  expect(q('[data-ref="s2"]').textContent!.replace(/\s+/g, '')).toBe('↖回頭提：捷運的經費1:00');
  expect(all('#track-graph path.tg-hit').map((p) => p.dataset.edge)).toEqual(['s5>s4']); // 到別的討論點的回應不畫線
  click('[data-ref="s2"]');
  expect(q('[data-point-row="p2"]').getAttribute('aria-current')).toBe('true');
  expect(q('#point-detail').dataset.point).toBe('p2');
  expect(q('#track-graph').dataset.track).toBe('p2');
  expect(q('#point-title').textContent).toBe('捷運的經費');
  expect(all('#track-graph .tg-node.arrived').map((n) => n.dataset.pointUnit)).toEqual(['s2']);
  // 捲到那個方塊（等兩個畫格）
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))));
  expect(scrolled).toEqual(['s2']);
  // 從清單選討論點：不標任何單位
  click('[data-point-row="p3"]');
  click('[data-point-row="p2"]');
  expect(all('#track-graph .arrived')).toEqual([]);
  expect(scrolled).toEqual(['s2']);
  // 不拿掉：捲動是兩個畫面之後才做，測試結束後才輪到的那一次不能丟錯
  Element.prototype.scrollIntoView = () => {};
});

test('points can overlap: a unit is in the graph of each of its points; a stack has one 回頭提 button for each other point; an indirect reply is a dotted line', () => {
  // p3 的 s2 也在 p2；s5 回應的 s4、s1 都不在 p3：虛線接到往上最近的 s2
  app.points = [{ id: 'p1', title: '捷運怎麼蓋', units: ['s0'] }, { id: 'p2', title: '捷運的經費', units: ['s1', 's2', 's3', 's4', 's5'] }, { id: 'p3', title: '預算多少', units: ['s2', 's5'] }, { id: 'p4', title: '補助', units: ['s2', 's3'] }];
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
  // s5 回應 p2 的兩個單位（s4、s1）：一個按鈕（第一個）
  expect(all('#track-graph .tg-ref').map((b) => [b.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, b.dataset.ref, b.dataset.refPoint])).toEqual([['s2', 's1', 'p2'], ['s5', 's4', 'p2']]);
  // 一疊的兩個單位（s2、s3）都回頭提 p2 的 s1：一疊一個按鈕
  click('[data-point-row="p4"]');
  expect(all('#track-graph [data-point-unit]').map((r) => r.dataset.stackOf)).toEqual(['s2', 's2']);
  expect(all('#track-graph .tg-ref').map((b) => [b.closest<HTMLElement>('[data-point-unit]')!.dataset.pointUnit, b.dataset.ref, b.dataset.refPoint])).toEqual([['s2', 's1', 'p2']]);
  click('[data-ref="s1"]');
  expect(q('#track-graph').dataset.track).toBe('p2');
  expect(all('#track-graph .tg-node.arrived').map((n) => n.dataset.pointUnit)).toEqual(['s1']);
});

test('an analysis with no points tells the user to do the reply passes again; an analysis with no exchange says so', () => {
  app.points = [];
  flushSync();
  expect(q('#points-empty').textContent).toContain('沒有找到交鋒');
  app.points = null;
  flushSync();
  expect(q('#points-none').textContent).toContain('還沒有整理討論點');
  expect(q('#points-redo').textContent).toBe('只重做交鋒分析');
  expect(q('#point-list')).toBeNull();
});
