// 發佈的控制項：分析沒做完不出現；三種狀態；第一次發佈前要確認，重新發佈不用再問
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
const { AppState } = await import('#lib/web/app.svelte.ts');
const { appContext } = await import('#lib/web/context.ts');
// 這個檔案自己的 AppState（不改全域的那一個），用 context 給元件
const app = new AppState();
const { default: PublishControl } = await import('#lib/web/workspace/analysis/components/PublishControl.svelte');

let target: HTMLElement;
let comp: Record<string, unknown> | null = null;
let state: { state: string; publishedAt?: string };
let calls: string[];
beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  calls = [];
  state = { state: 'none' };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { method?: string }) => {
      const m = init?.method ?? 'GET';
      calls.push(`${m} ${url}`);
      if (m === 'POST') state = { state: 'current', publishedAt: '2026-10-29T00:00:00Z' };
      if (m === 'DELETE') state = { state: 'none' };
      return new Response(JSON.stringify(state), { status: 200, headers: { 'content-type': 'application/json' } });
    }),
  );
  app.catalog.runs = [
    {
      id: 'r1',
      stages: {
        transcript: { status: 'done' },
        speakers: { status: 'done' },
        units: { status: 'done' },
        analysis: { status: 'done' },
        summary: { status: 'pending' },
      },
    },
  ];
  app.runId = 'r1';
  app.results.partial = false;
  app.publish = null;
  app.publishAsk = false;
  app.publishError = '';
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  target.remove();
  vi.unstubAllGlobals();
});
const show = async () => {
  comp = mount(PublishControl, { target, context: appContext(app) });
  flushSync();
  await vi.waitFor(() => expect(app.publish).not.toBeNull());
  flushSync();
};
const q = (s: string) => target.querySelector<HTMLElement>(s);

test('no control while the analysis is not done', async () => {
  app.catalog.runs = [{ id: 'r1', stages: { analysis: { status: 'running' } } }];
  comp = mount(PublishControl, { target, context: appContext(app) });
  flushSync();
  await Promise.resolve();
  expect(q('#publish-control')).toBeNull();
  expect(calls).toEqual([]); // 還沒做完就不問伺服器
});

test('not published: a publish button; it asks first and only the confirmation publishes', async () => {
  await show();
  expect(q('#publish')!.textContent).toBe('發佈到公開網站');
  expect(q('#unpublish')).toBeNull();
  // 發佈是次要的動作：外框按鈕，不是和「下一步」一樣的實心按鈕
  expect(q('#publish')!.classList.contains('outline')).toBe(true);
  expect(q('#publish')!.classList.contains('primary')).toBe(false);
  q('#publish')!.click();
  flushSync();
  expect(app.publishAsk).toBe(true);
  expect(calls.some((c) => c.startsWith('POST'))).toBe(false);
  app.cancelPublish();
  expect(app.publishAsk).toBe(false);
  expect(calls.some((c) => c.startsWith('POST'))).toBe(false); // 取消：什麼都沒複製
  q('#publish')!.click();
  await app.publishNow(); // 確認
  flushSync();
  expect(calls).toContain('POST /api/runs/r1/publish');
  expect(q('#publish-state')!.textContent).toContain('已發佈');
  expect(q('#publish')).toBeNull();
  expect(q('#unpublish')).not.toBeNull();
});

test('published and current: the date and an unpublish action; unpublish goes back to the publish state', async () => {
  state = { state: 'current', publishedAt: '2026-10-29T00:00:00Z' };
  await show();
  expect(q('#publish-state')!.textContent).toMatch(/已發佈 · 2026/);
  expect(q('#publish')).toBeNull();
  q('#unpublish')!.click();
  await vi.waitFor(() => expect(calls).toContain('DELETE /api/runs/r1/publish'));
  await vi.waitFor(() => expect(app.publish?.state).toBe('none'));
  flushSync();
  expect(q('#publish')!.textContent).toBe('發佈到公開網站');
});

test('changed since publishing: says it is out of date and publishes again without asking', async () => {
  state = { state: 'changed', publishedAt: '2026-10-29T00:00:00Z' };
  await show();
  expect(q('#publish-state')!.textContent).toContain('不是最新');
  expect(q('#publish')!.textContent).toBe('重新發佈');
  q('#publish')!.click();
  flushSync();
  expect(app.publishAsk).toBe(false);
  await vi.waitFor(() => expect(calls).toContain('POST /api/runs/r1/publish'));
});

test('a category correction that was saved asks the server for the state again', async () => {
  state = { state: 'current', publishedAt: '2026-10-29T00:00:00Z' };
  await show();
  const before = calls.filter((c) => c.startsWith('GET')).length;
  state = { state: 'changed', publishedAt: '2026-10-29T00:00:00Z' };
  app.results.overridesSaved++;
  await vi.waitFor(() => expect(app.publish?.state).toBe('changed'));
  expect(calls.filter((c) => c.startsWith('GET')).length).toBeGreaterThan(before);
});
