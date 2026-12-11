// 首頁：網址表單（空的、不是 YouTube 的、正確的）和分析紀錄的卡片
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const goto = vi.fn(async () => {});
vi.mock('$app/navigation', () => ({ goto }));

const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { default: HomeForm } = await import('#lib/web/main/HomeForm.svelte');
const { default: RunTile } = await import('#lib/web/main/RunTile.svelte');
const { default: RunTiles } = await import('#lib/web/main/RunTiles.svelte');

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  goto.mockClear();
  app.catalog.runs = [];
  app.catalog.collections = [];
  app.catalog.collection = 'unsorted';
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('no network'))),
  );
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
  (target.querySelector('#home-form') as HTMLFormElement).dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  );
  flushSync();
};

test('empty URL: asks for the URL and stays on the page', () => {
  comp = mount(HomeForm, { target, context: appContext(app) });
  flushSync();
  submit('');
  expect(target.querySelector('#home-error')!.textContent).toContain('請先貼上');
  expect(goto).not.toHaveBeenCalled();
});

test('not a YouTube URL: refused on the page', () => {
  comp = mount(HomeForm, { target, context: appContext(app) });
  flushSync();
  submit('https://example.com/watch');
  expect(target.querySelector('#home-error')!.textContent).toContain('不是 YouTube');
  expect(goto).not.toHaveBeenCalled();
});

test('valid URL: opens /new with the encoded URL', () => {
  comp = mount(HomeForm, { target, context: appContext(app) });
  flushSync();
  submit(' https://www.youtube.com/watch?v=Uu0abOLw5bs ');
  expect(goto).toHaveBeenCalledWith(`/new?url=${encodeURIComponent('https://www.youtube.com/watch?v=Uu0abOLw5bs')}`);
  expect(target.querySelector('#home-error')!.textContent!.trim()).toBe('');
});

test('a tile shows the thumbnail, title, candidates, five marks and time, and opens the run', () => {
  const run = {
    id: 'r1',
    createdAt: '2026-10-31T06:20:00Z',
    source: { kind: 'youtube', title: '市長候選人政見會', videoId: 'Uu0abOLw5bs' },
    candidates: ['甲', '乙'],
    stages: stage({ transcript: 'done', speakers: 'done', units: 'done', analysis: 'done', summary: 'pending' }),
  };
  comp = mount(RunTile, { target, context: appContext(app), props: { run } });
  flushSync();
  const tile = target.querySelector('button.tile') as HTMLElement;
  expect(tile.querySelector('img')!.getAttribute('src')).toBe('https://i.ytimg.com/vi/Uu0abOLw5bs/hqdefault.jpg');
  expect(tile.textContent).toContain('市長候選人政見會');
  expect(tile.textContent).toContain('甲、乙');
  expect(tile.querySelectorAll('.tile-steps .m').length).toBe(5);
  expect(
    [...tile.querySelectorAll('.tile-steps .m')].map((m) =>
      [...m.classList].find((c) => c !== 'm' && !c.startsWith('svelte-')),
    ),
  ).toEqual(['done', 'done', 'done', 'done', 'todo']);
  expect(tile.textContent).toContain('已完成 4 / 5 步');
  tile.click();
  expect(goto).toHaveBeenCalledWith('/runs/r1');
});

test('a tile without a video, or with a thumbnail that fails to load, shows a neutral picture', () => {
  comp = mount(RunTile, {
    target,
    context: appContext(app),
    props: { run: { id: 'r2', source: { kind: 'sample', title: '範例' }, stages: {} } },
  });
  flushSync();
  expect(target.querySelector('img')).toBeNull();
  expect(target.querySelector('.tile-pic')).not.toBeNull();
  expect(target.textContent).toContain('範例');
  unmount(comp);
  comp = mount(RunTile, {
    target,
    context: appContext(app),
    props: { run: { id: 'r3', source: { kind: 'youtube', title: 'Y', videoId: 'abcdefghijk' }, stages: {} } },
  });
  flushSync();
  target.querySelector('img')!.dispatchEvent(new Event('error'));
  flushSync();
  expect(target.querySelector('img')).toBeNull();
  expect(target.textContent).toContain('Y');
});

test('a failed or running step is named in the tile status', () => {
  comp = mount(RunTile, {
    target,
    context: appContext(app),
    props: {
      run: {
        id: 'r4',
        source: { kind: 'youtube', title: 'Z' },
        stages: stage({ transcript: 'done', speakers: 'done', analysis: 'failed' }),
      },
    },
  });
  flushSync();
  expect(target.textContent).toContain('逐句分類失敗');
});

test('an unreadable run shows a tile that does not open', () => {
  comp = mount(RunTile, {
    target,
    context: appContext(app),
    props: { run: { id: 'abcdef12-0000', unreadable: true, error: 'bad json' } },
  });
  flushSync();
  const tile = target.querySelector('.tile.unreadable') as HTMLElement;
  expect(tile.textContent).toContain('讀不了');
  expect(target.querySelector('button.tile')).toBeNull();
  tile.click();
  expect(goto).not.toHaveBeenCalled();
});

test('tiles: the empty state, then one tile per run in the given (newest first) order', () => {
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  expect(target.querySelector('#runs-empty')).not.toBeNull();
  app.catalog.runs = [
    { id: 'a', source: { kind: 'youtube', title: '新的' }, stages: {} },
    { id: 'b', source: { kind: 'youtube', title: '舊的' }, stages: {} },
  ];
  flushSync();
  expect([...target.querySelectorAll('.tile')].map((t) => t.getAttribute('data-run'))).toEqual(['a', 'b']);
  expect(target.querySelector('#runs-empty')).toBeNull();
});

test('the home page shows the five steps as a plain numbered list with one line each, and none of them is a control', async () => {
  const { default: HowSteps } = await import('#lib/web/main/HowSteps.svelte');
  comp = mount(HowSteps, { target, context: appContext(app) });
  flushSync();
  expect([...target.querySelectorAll('.how li p')].map((p) => p.textContent)).toEqual([
    '影片來源',
    '講者與段落',
    '切分單位',
    '逐句分類',
    '政見摘要',
  ]);
  expect([...target.querySelectorAll('.how li small')].every((e) => e.textContent!.length > 5)).toBe(true);
  expect(target.querySelectorAll('.how a, .how button, .how [tabindex], .how [role="button"]')).toHaveLength(0);
});

const okFetch = () =>
  vi.fn(
    async () =>
      new Response(JSON.stringify({ deleted: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );

test('the delete button asks in the tile and does not open the run; cancel keeps the run', async () => {
  const run = { id: 'r1', source: { kind: 'youtube', title: '要刪的' }, stages: {} };
  app.catalog.runs = [run];
  comp = mount(RunTile, { target, context: appContext(app), props: { run } });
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
  expect(app.catalog.runs.map((r) => r.id)).toEqual(['r1']);
  // Esc 也是取消
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  target.querySelector('#delete-ask-r1')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  flushSync();
  expect(target.querySelector('#delete-ask-r1')).toBeNull();
});

test('confirming deletes the run through the API and takes it off the list; an error stays in the tile', async () => {
  app.catalog.runs = [
    { id: 'a', source: { kind: 'youtube', title: '新的' }, stages: {} },
    { id: 'b', source: { kind: 'youtube', title: '舊的' }, stages: {} },
  ];
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  const fetchMock = okFetch();
  vi.stubGlobal('fetch', fetchMock);
  (target.querySelector('[data-delete-run="a"]') as HTMLElement).click();
  flushSync();
  (target.querySelector('#delete-ask-a [data-delete-ok]') as HTMLElement).click();
  await vi.waitFor(() =>
    expect([...target.querySelectorAll('.tile')].map((t) => t.getAttribute('data-run'))).toEqual(['b']),
  );
  expect(fetchMock).toHaveBeenCalledWith('/api/runs/a', expect.objectContaining({ method: 'DELETE' }));

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ error: '刪不掉' }), { status: 500 })),
  );
  (target.querySelector('[data-delete-run="b"]') as HTMLElement).click();
  flushSync();
  (target.querySelector('#delete-ask-b [data-delete-ok]') as HTMLElement).click();
  await vi.waitFor(() => expect(target.querySelector('#delete-ask-b [role="alert"]')?.textContent).toBe('刪不掉'));
  expect(app.catalog.runs.map((r) => r.id)).toEqual(['b']);
});

test('the confirmation says that a published run is unpublished and a running step stops; an unreadable tile can be deleted', () => {
  comp = mount(RunTile, {
    target,
    context: appContext(app),
    props: {
      run: {
        id: 'p1',
        source: { kind: 'youtube', title: 'P' },
        published: true,
        stages: stage({ transcript: 'done', analysis: 'running' }),
      },
    },
  });
  flushSync();
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  expect(target.querySelector('[data-note="published"]')!.textContent).toBe('也會取消發佈。');
  expect(target.querySelector('[data-note="running"]')!.textContent).toBe('進行中的步驟會停止。');
  unmount(comp);
  comp = mount(RunTile, {
    target,
    context: appContext(app),
    props: { run: { id: 'abcdef12-0000', unreadable: true, error: 'bad json' } },
  });
  flushSync();
  (target.querySelector('[data-delete-run]') as HTMLElement).click();
  flushSync();
  expect(target.querySelector('[role="alertdialog"]')!.textContent).toContain('讀不了的紀錄 abcdef12');
});

// ---------- 分區 ----------
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const three = () => {
  app.catalog.runs = [
    { id: 'a', source: { kind: 'youtube', title: '市長' }, stages: {} },
    { id: 'b', source: { kind: 'youtube', title: '公投' }, stages: {} },
    { id: 'c', source: { kind: 'youtube', title: '沒分' }, stages: {} },
  ];
  app.catalog.collections = [
    { id: 's1', name: '2026地方選舉', runs: ['a'] },
    { id: 's2', name: '2026公投', runs: ['b'] },
  ];
};
const rows = () =>
  [...target.querySelectorAll('#collections .coll')].map((li) => [
    li.getAttribute('data-collection'),
    li.querySelector('.coll-name')!.textContent,
    li.querySelector('.coll-n')!.textContent,
  ]);
const tiles = () => [...target.querySelectorAll('.tile')].map((t) => t.getAttribute('data-run'));

test('the collection list: the user order, 未歸類 last with a count, and only the tiles of the chosen collection', () => {
  three();
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  expect(rows()).toEqual([
    ['s1', '2026地方選舉', '1'],
    ['s2', '2026公投', '1'],
    ['unsorted', '未歸類', '1'],
  ]);
  expect(target.querySelector('#runs-title')!.textContent).toBe('未歸類');
  expect(tiles()).toEqual(['c']);
  (target.querySelector('[data-collection="s2"] .coll-pick') as HTMLElement).click();
  flushSync();
  expect(app.catalog.collection).toBe('s2');
  expect(goto).toHaveBeenCalledWith('/?collection=s2', { replace: true, shallow: true });
  expect(target.querySelector('#runs-title')!.textContent).toBe('2026公投');
  expect(tiles()).toEqual(['b']);
  expect(target.querySelector('[data-collection="unsorted"] [data-delete-collection]')).toBeNull(); // 未歸類不能刪
  expect(target.querySelector('[data-collection="unsorted"]')!.getAttribute('draggable')).toBeNull();
});

test('an empty collection says how to fill it; a collection that is gone falls back to 未歸類', () => {
  three();
  app.catalog.collections = [...app.catalog.collections, { id: 's3', name: '空的', runs: [] }];
  app.catalog.collection = 's3';
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  expect(target.querySelector('#runs-empty')!.textContent).toContain('拖到左邊');
  app.catalog.collection = 'gone';
  flushSync();
  expect(target.querySelector('#runs-title')!.textContent).toBe('未歸類');
});

test('add a collection with the text box: Enter saves it and opens it, Escape cancels', async () => {
  three();
  const fetch = vi.fn(async () =>
    json({ collections: [...app.catalog.collections, { id: 's9', name: '2024總統大選', runs: [] }] }),
  );
  vi.stubGlobal('fetch', fetch);
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  (target.querySelector('#collection-add') as HTMLElement).click();
  await new Promise((r) => setTimeout(r));
  flushSync();
  let input = target.querySelector('#collection-new') as HTMLInputElement;
  input.value = 'x';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  flushSync();
  expect(target.querySelector('#collection-new')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  (target.querySelector('#collection-add') as HTMLElement).click();
  await new Promise((r) => setTimeout(r));
  flushSync();
  input = target.querySelector('#collection-new') as HTMLInputElement;
  input.value = '2024總統大選';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await vi.waitFor(() => expect(target.querySelector('#collection-new')).toBeNull());
  expect(fetch).toHaveBeenCalledWith(
    '/api/collections',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: '2024總統大選' }) }),
  );
  expect(app.catalog.collection).toBe('s9');
  expect(rows().map((r) => r[1])).toEqual(['2026地方選舉', '2026公投', '2024總統大選', '未歸類']);
});

test('a refused name keeps the text box and shows the reason', async () => {
  three();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ error: '已經有「2026公投」這個分區' }), { status: 400 })),
  );
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  (target.querySelector('#collection-add') as HTMLElement).click();
  await new Promise((r) => setTimeout(r));
  flushSync();
  const input = target.querySelector('#collection-new') as HTMLInputElement;
  input.value = '2026公投';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await vi.waitFor(() => expect(target.querySelector('#collection-error')?.textContent).toContain('已經有'));
  expect(target.querySelector('#collection-new')).not.toBeNull();
});

test('a double click renames a collection in place', async () => {
  three();
  const fetch = vi.fn(async () =>
    json({ collections: [{ ...app.catalog.collections[0], name: '2026九合一' }, app.catalog.collections[1]] }),
  );
  vi.stubGlobal('fetch', fetch);
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  (target.querySelector('[data-collection="s1"] .coll-pick') as HTMLElement).dispatchEvent(
    new MouseEvent('dblclick', { bubbles: true }),
  );
  await new Promise((r) => setTimeout(r));
  flushSync();
  const input = target.querySelector('[data-rename="s1"]') as HTMLInputElement;
  expect(input.value).toBe('2026地方選舉');
  input.value = '2026九合一';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await vi.waitFor(() => expect(target.querySelector('[data-rename="s1"]')).toBeNull());
  expect(fetch).toHaveBeenCalledWith('/api/collections/s1', expect.objectContaining({ method: 'PATCH' }));
  expect(rows()[0][1]).toBe('2026九合一');
});

test('delete asks in the row and says how many runs go to 未歸類', async () => {
  three();
  const fetch = vi.fn(async () => json({ collections: [app.catalog.collections[1]] }));
  vi.stubGlobal('fetch', fetch);
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  (target.querySelector('[data-delete-collection="s1"]') as HTMLElement).click();
  flushSync();
  expect(target.querySelector('[data-collection="s1"] .coll-ask')!.textContent).toContain(
    '刪除「2026地方選舉」？1 筆分析會移到未歸類。',
  );
  expect(fetch).not.toHaveBeenCalled();
  (target.querySelector('[data-delete-collection-ok]') as HTMLElement).click();
  await vi.waitFor(() => expect(rows().map((r) => r[0])).toEqual(['s2', 'unsorted']));
  expect(fetch).toHaveBeenCalledWith('/api/collections/s1', expect.objectContaining({ method: 'DELETE' }));
  expect(rows()[1][2]).toBe('2'); // 那一筆回到未歸類
});

// jsdom 沒有拖放的資料：自己做一個
const dragEvent = (type: string, data: Record<string, string>) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'dataTransfer', {
    value: {
      types: Object.keys(data),
      getData: (k: string) => data[k] ?? '',
      setData: (k: string, v: string) => (data[k] = v),
      dropEffect: '',
      effectAllowed: '',
    },
  });
  Object.defineProperty(e, 'clientY', { value: 0 });
  return e;
};

test('a tile dragged onto a collection name moves the run there; onto 未歸類 takes it out', async () => {
  three();
  const fetch = vi.fn(async (_url: string, init: { body: string }) => {
    const to = JSON.parse(init.body).collection;
    const run = _url.split('/')[3];
    return json({
      collections: app.catalog.collections.map((s) => ({
        ...s,
        runs: s.id === to ? [...s.runs, run] : s.runs.filter((r) => r !== run),
      })),
    });
  });
  vi.stubGlobal('fetch', fetch);
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  const data: Record<string, string> = {};
  target.querySelector('[data-tile="c"]')!.dispatchEvent(dragEvent('dragstart', data));
  expect(data).toEqual({ 'application/x-debate-run': 'c' });
  const row = target.querySelector('[data-collection="s2"]')!;
  const over = dragEvent('dragover', data);
  row.dispatchEvent(over);
  expect(over.defaultPrevented).toBe(true);
  flushSync();
  expect(row.classList.contains('drop')).toBe(true);
  row.dispatchEvent(dragEvent('drop', data));
  await vi.waitFor(() => expect(tiles()).toEqual([])); // 未歸類空了
  expect(fetch).toHaveBeenCalledWith(
    '/api/runs/c/collection',
    expect.objectContaining({ method: 'PUT', body: JSON.stringify({ collection: 's2' }) }),
  );
  expect(rows()[1][2]).toBe('2');
  target
    .querySelector('[data-collection="unsorted"]')!
    .dispatchEvent(dragEvent('drop', { 'application/x-debate-run': 'a' }));
  await vi.waitFor(() =>
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/runs/a/collection',
      expect.objectContaining({ body: JSON.stringify({ collection: null }) }),
    ),
  );
});

test('a collection name dragged onto another one changes the order', async () => {
  three();
  const fetch = vi.fn(async (_url: string, init: { body: string }) =>
    json({
      collections: JSON.parse(init.body).ids.map((id: string) => app.catalog.collections.find((s) => s.id === id)),
    }),
  );
  vi.stubGlobal('fetch', fetch);
  comp = mount(RunTiles, { target, context: appContext(app) });
  flushSync();
  const data: Record<string, string> = {};
  target.querySelector('[data-collection="s2"]')!.dispatchEvent(dragEvent('dragstart', data));
  const first = target.querySelector('[data-collection="s1"]')!;
  first.dispatchEvent(dragEvent('dragover', data)); // 在上半部：放在它前面
  first.dispatchEvent(dragEvent('drop', data));
  await vi.waitFor(() => expect(rows().map((r) => r[0])).toEqual(['s2', 's1', 'unsorted']));
  expect(fetch).toHaveBeenCalledWith(
    '/api/collections/order',
    expect.objectContaining({ method: 'PUT', body: JSON.stringify({ ids: ['s2', 's1'] }) }),
  );
});
