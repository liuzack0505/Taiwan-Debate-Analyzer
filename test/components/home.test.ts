// 首頁：網址表單（空的、不是 YouTube 的、正確的）和分析紀錄的卡片
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const goto = vi.fn(async () => {});
vi.mock('$app/navigation', () => ({ goto }));

const { app } = await import('../../src/lib/client/app.svelte.ts');
const { default: HomeForm } = await import('../../src/lib/components/HomeForm.svelte');
const { default: RunTile } = await import('../../src/lib/components/RunTile.svelte');
const { default: RunTiles } = await import('../../src/lib/components/RunTiles.svelte');

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  goto.mockClear();
  app.runs = [];
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no network'))));
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
  vi.unstubAllGlobals();
});
const stage = (s: Record<string, string>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { status: v }]));
const submit = (value: string) => {
  const input = target.querySelector('#yt-url') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  (target.querySelector('#home-form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  flushSync();
};

test('empty URL: asks for the URL and stays on the page', () => {
  comp = mount(HomeForm, { target });
  flushSync();
  submit('');
  expect(target.querySelector('#home-error')!.textContent).toContain('請先貼上');
  expect(goto).not.toHaveBeenCalled();
});

test('not a YouTube URL: refused on the page', () => {
  comp = mount(HomeForm, { target });
  flushSync();
  submit('https://example.com/watch');
  expect(target.querySelector('#home-error')!.textContent).toContain('不是 YouTube');
  expect(goto).not.toHaveBeenCalled();
});

test('valid URL: opens /new with the encoded URL', () => {
  comp = mount(HomeForm, { target });
  flushSync();
  submit(' https://www.youtube.com/watch?v=Uu0abOLw5bs ');
  expect(goto).toHaveBeenCalledWith(`/new?url=${encodeURIComponent('https://www.youtube.com/watch?v=Uu0abOLw5bs')}`);
  expect(target.querySelector('#home-error')!.textContent!.trim()).toBe('');
});

test('a tile shows the thumbnail, title, candidates, five marks and time, and opens the run', () => {
  const run = { id: 'r1', createdAt: '2026-10-31T06:20:00Z', source: { kind: 'youtube', title: '市長候選人政見會', videoId: 'Uu0abOLw5bs' }, candidates: ['甲', '乙'], stages: stage({ transcript: 'done', speakers: 'done', units: 'done', analysis: 'done', summary: 'pending' }) };
  comp = mount(RunTile, { target, props: { run } });
  flushSync();
  const tile = target.querySelector('button.tile') as HTMLElement;
  expect(tile.querySelector('img')!.getAttribute('src')).toBe('https://i.ytimg.com/vi/Uu0abOLw5bs/hqdefault.jpg');
  expect(tile.textContent).toContain('市長候選人政見會');
  expect(tile.textContent).toContain('甲、乙');
  expect(tile.querySelectorAll('.tile-steps .m').length).toBe(5);
  expect([...tile.querySelectorAll('.tile-steps .m')].map((m) => [...m.classList].find((c) => c !== 'm' && !c.startsWith('svelte-')))).toEqual(['done', 'done', 'done', 'done', 'todo']);
  expect(tile.textContent).toContain('已完成 4 / 5 步');
  tile.click();
  expect(goto).toHaveBeenCalledWith('/runs/r1');
});

test('a tile without a video, or with a thumbnail that fails to load, shows a neutral picture', () => {
  comp = mount(RunTile, { target, props: { run: { id: 'r2', source: { kind: 'sample', title: '範例' }, stages: {} } } });
  flushSync();
  expect(target.querySelector('img')).toBeNull();
  expect(target.querySelector('.tile-pic')).not.toBeNull();
  expect(target.textContent).toContain('範例');
  unmount(comp);
  comp = mount(RunTile, { target, props: { run: { id: 'r3', source: { kind: 'youtube', title: 'Y', videoId: 'abcdefghijk' }, stages: {} } } });
  flushSync();
  target.querySelector('img')!.dispatchEvent(new Event('error'));
  flushSync();
  expect(target.querySelector('img')).toBeNull();
  expect(target.textContent).toContain('Y');
});

test('a failed or running step is named in the tile status', () => {
  comp = mount(RunTile, { target, props: { run: { id: 'r4', source: { kind: 'youtube', title: 'Z' }, stages: stage({ transcript: 'done', speakers: 'done', analysis: 'failed' }) } } });
  flushSync();
  expect(target.textContent).toContain('逐句分類失敗');
});

test('an unreadable run shows a tile that does not open', () => {
  comp = mount(RunTile, { target, props: { run: { id: 'abcdef12-0000', unreadable: true, error: 'bad json' } } });
  flushSync();
  const tile = target.querySelector('.tile.unreadable') as HTMLElement;
  expect(tile.textContent).toContain('讀不了');
  expect(target.querySelector('button.tile')).toBeNull();
  tile.click();
  expect(goto).not.toHaveBeenCalled();
});

test('tiles: the empty state, then one tile per run in the given (newest first) order', () => {
  comp = mount(RunTiles, { target });
  flushSync();
  expect(target.querySelector('#runs-empty')).not.toBeNull();
  app.runs = [
    { id: 'a', source: { kind: 'youtube', title: '新的' }, stages: {} },
    { id: 'b', source: { kind: 'youtube', title: '舊的' }, stages: {} },
  ];
  flushSync();
  expect([...target.querySelectorAll('.tile')].map((t) => t.getAttribute('data-run'))).toEqual(['a', 'b']);
  expect(target.querySelector('#runs-empty')).toBeNull();
});

test('the home page shows the five steps as a plain numbered list with one line each, and none of them is a control', async () => {
  const { default: HowSteps } = await import('../../src/lib/components/HowSteps.svelte');
  comp = mount(HowSteps, { target });
  flushSync();
  expect([...target.querySelectorAll('.how li p')].map((p) => p.textContent)).toEqual(['影片來源', '講者與段落', '切分單位', '逐句分類', '政見摘要']);
  expect([...target.querySelectorAll('.how li small')].every((e) => e.textContent!.length > 5)).toBe(true);
  expect(target.querySelectorAll('.how a, .how button, .how [tabindex], .how [role="button"]')).toHaveLength(0);
});

const okFetch = () => vi.fn(async () => new Response(JSON.stringify({ deleted: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

test('the delete button asks in the tile and does not open the run; cancel keeps the run', async () => {
  const run = { id: 'r1', source: { kind: 'youtube', title: '要刪的' }, stages: {} };
  app.runs = [run];
  comp = mount(RunTile, { target, props: { run } });
  flushSync();
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  expect(goto).not.toHaveBeenCalled();
  const ask = target.querySelector('#delete-ask-r1') as HTMLElement;
  expect(ask.getAttribute('role')).toBe('alertdialog');
  expect(ask.textContent).toContain('刪除「要刪的」？刪除後不能復原。');
  expect(ask.querySelector('[data-note]')).toBeNull();
  (ask.querySelector('[data-delete-no]') as HTMLElement).click();
  flushSync();
  expect(target.querySelector('#delete-ask-r1')).toBeNull();
  expect(app.runs.map((r) => r.id)).toEqual(['r1']);
  // Esc 也是取消
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  target.querySelector('#delete-ask-r1')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  flushSync();
  expect(target.querySelector('#delete-ask-r1')).toBeNull();
});

test('confirming deletes the run through the API and takes it off the list; an error stays in the tile', async () => {
  app.runs = [
    { id: 'a', source: { kind: 'youtube', title: '新的' }, stages: {} },
    { id: 'b', source: { kind: 'youtube', title: '舊的' }, stages: {} },
  ];
  comp = mount(RunTiles, { target });
  flushSync();
  const fetchMock = okFetch();
  vi.stubGlobal('fetch', fetchMock);
  (target.querySelector('[data-delete-run="a"]') as HTMLElement).click();
  flushSync();
  (target.querySelector('#delete-ask-a [data-delete-ok]') as HTMLElement).click();
  await vi.waitFor(() => expect([...target.querySelectorAll('.tile')].map((t) => t.getAttribute('data-run'))).toEqual(['b']));
  expect(fetchMock).toHaveBeenCalledWith('/api/runs/a', expect.objectContaining({ method: 'DELETE' }));

  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: '刪不掉' }), { status: 500 })));
  (target.querySelector('[data-delete-run="b"]') as HTMLElement).click();
  flushSync();
  (target.querySelector('#delete-ask-b [data-delete-ok]') as HTMLElement).click();
  await vi.waitFor(() => expect(target.querySelector('#delete-ask-b [role="alert"]')?.textContent).toBe('刪不掉'));
  expect(app.runs.map((r) => r.id)).toEqual(['b']);
});

test('the confirmation says that a published run is unpublished and a running step stops; an unreadable tile can be deleted', () => {
  comp = mount(RunTile, { target, props: { run: { id: 'p1', source: { kind: 'youtube', title: 'P' }, published: true, stages: stage({ transcript: 'done', analysis: 'running' }) } } });
  flushSync();
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  expect(target.querySelector('[data-note="published"]')!.textContent).toBe('也會取消發佈。');
  expect(target.querySelector('[data-note="running"]')!.textContent).toBe('進行中的步驟會停止。');
  unmount(comp);
  comp = mount(RunTile, { target, props: { run: { id: 'abcdef12-0000', unreadable: true, error: 'bad json' } } });
  flushSync();
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  expect(target.querySelector('[role="alertdialog"]')!.textContent).toContain('讀不了的紀錄 abcdef12');
});
