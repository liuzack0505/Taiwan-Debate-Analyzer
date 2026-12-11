// 新分析頁（/new?url=）：沒有可用的網址就回首頁；有就自己找一次候選人（同一個網址不重複找），不建立紀錄
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const goto = vi.fn(async () => {});
const pageState = { url: new URL('http://localhost/new') };
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({ page: pageState }));

const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { default: NewPage } = await import('../../../../src/routes/new/+page.svelte');

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  goto.mockClear();
  app.closeRun();
  app.newRun.pre = null;
  fetchSpy = vi.fn(
    async () =>
      new Response(JSON.stringify({ candidates: [{ name: '甲', number: 1 }], moderator: '主' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
  vi.unstubAllGlobals();
});
const open = (url: string) => {
  pageState.url = new URL(`http://localhost/new${url}`);
  comp = mount(NewPage, { target, context: appContext(app) });
  flushSync();
};

test('no url, or a url that is not a YouTube video: back to the home page, no search', () => {
  open('');
  open('?url=https%3A%2F%2Fexample.com%2Fx');
  expect(goto).toHaveBeenCalledTimes(2);
  expect(goto).toHaveBeenCalledWith('/', { replace: true });
  expect(fetchSpy).not.toHaveBeenCalled();
});

test('a valid url starts the candidate search once by itself and makes no run', async () => {
  const url = 'https://www.youtube.com/watch?v=Uu0abOLw5bs';
  open(`?url=${encodeURIComponent(url)}`);
  await vi.waitFor(() => expect(app.newRun.pre?.rows.length).toBe(1));
  expect(app.view).toBe('new');
  expect(app.newRun.url).toBe(url);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(fetchSpy.mock.calls[0][0]).toBe('/api/candidates');
  expect(app.runId).toBeNull();
  // 同一個網址再打開一次（開發時 effect 會跑兩次、重新整理）：結果還在就不重複找
  unmount(comp!);
  comp = null;
  open(`?url=${encodeURIComponent(url)}`);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test('the candidate editor is there from the start, and stays (empty, with the reason) when the search fails', async () => {
  fetchSpy.mockImplementation(
    async () =>
      new Response(JSON.stringify({ error: '模型沒有回應' }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      }),
  );
  open(`?url=${encodeURIComponent('https://www.youtube.com/watch?v=Uu0abOLw5bs')}`);
  expect(app.newRun.pre).toEqual({ url: 'https://www.youtube.com/watch?v=Uu0abOLw5bs', rows: [], moderator: '' }); // 還在找：空的名單已經可以編輯
  await vi.waitFor(() => expect(app.newRun.finding).toBe(false));
  expect(app.newRun.pre?.rows).toEqual([]);
  expect(app.newRun.loadStatus).toContain('模型沒有回應');
  expect(app.newRun.loadError).toBe(true);
});
