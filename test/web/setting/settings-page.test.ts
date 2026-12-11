// 設定頁：三區和目前的值、改了會在下面那條列出來、改回原值就不算變更、加減到範圍的盡頭、TypeSafe 沒有測試按鈕、存好的金鑰只看得到最後 4 個字
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const { SETTINGS, publicSettings } = await import('#lib/server/settings.ts');
const { default: SettingsPage } = await import('#lib/web/setting/SettingsPage.svelte');

let target: HTMLElement;
let c: ReturnType<typeof mount>;
let calls: { method: string; url: string; body: unknown }[];
const names = SETTINGS.map((d) => d.env);
let saved: Record<string, string | undefined>;
beforeEach(async () => {
  saved = Object.fromEntries(names.map((k) => [k, process.env[k]]));
  for (const k of names) delete process.env[k];
  process.env.OPENROUTER_API_KEY = 'sk-or-v1-secret-3f9a';
  process.env.JEV_CONCURRENCY = '32';
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: { method: string; body?: string }) => {
      calls.push({ method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(init.body) : undefined });
      const body = url === '/api/settings' ? publicSettings() : {};
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  target = document.createElement('div');
  document.body.append(target);
  c = mount(SettingsPage, { target });
  await vi.waitFor(() => expect(target.querySelector('[data-key="OPENROUTER_API_KEY"]')).not.toBeNull());
  flushSync();
});
afterEach(() => {
  unmount(c);
  target.remove();
  vi.unstubAllGlobals();
  for (const [k, v] of Object.entries(saved))
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
});
const q = <T extends Element = HTMLElement>(s: string) => target.querySelector<T>(s)!;
const row = (env: string) => q(`[data-setting="${env}"]`);
const bar = () => q('#save-summary').textContent!.replace(/\s+/g, ' ').trim();

test('the three sections show the current values; a saved key shows only its last 4 characters and an empty field', () => {
  expect([...target.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['API 金鑰', '模型', '流程參數']);
  const or = q('[data-key="OPENROUTER_API_KEY"]');
  expect(or.querySelector('[data-chip]')!.textContent).toBe('已設定');
  expect(or.querySelector<HTMLInputElement>('input')!.value).toBe('');
  expect(or.querySelector('[data-note]')!.textContent).toContain('…3f9a');
  expect(target.innerHTML).not.toContain('secret');
  expect(q('[data-key="TYPESAFE_API_KEY"] [data-chip]').textContent).toBe('尚未設定');
  expect(q('[data-key="TYPESAFE_API_KEY"] [data-test]')).toBeNull();
  expect(row('OPENROUTER_MODEL').querySelector<HTMLInputElement>('input')!.value).toBe('anthropic/claude-haiku-5.5');
  expect(row('ANALYSIS_BATCH').querySelector('.step-val')!.textContent).toContain('20');
  expect(bar()).toBe('沒有還沒儲存的變更。');
  expect(q<HTMLButtonElement>('#settings-save').disabled).toBe(true);
});

test('a change is counted and named in the bar, undoing it by hand drops it, and 儲存設定 sends only the changes', async () => {
  row('ANALYSIS_BATCH').querySelector<HTMLButtonElement>('[aria-label="增加每批句數"]')!.click();
  const key = q<HTMLInputElement>('[data-key="TYPESAFE_API_KEY"] input');
  key.value = 'ts-new-key';
  key.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  expect(bar()).toBe('2 項變更還沒儲存：TypeSafe 金鑰、每批句數。');
  row('ANALYSIS_BATCH').querySelector<HTMLButtonElement>('[aria-label="減少每批句數"]')!.click();
  key.value = '';
  key.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  expect(bar()).toBe('沒有還沒儲存的變更。');
  expect(row('ANALYSIS_BATCH').querySelector('.step-val')!.textContent).toContain('20');
  row('ANALYSIS_BATCH').querySelector<HTMLButtonElement>('[aria-label="增加每批句數"]')!.click();
  flushSync();
  q<HTMLButtonElement>('#settings-save').click();
  await vi.waitFor(() => expect(calls.some((x) => x.method === 'PUT')).toBe(true));
  expect(calls.find((x) => x.method === 'PUT')!.body).toEqual({ ANALYSIS_BATCH: 21 });
});

test('steppers stop at the limits; 還原預設 puts a model back; 進階 opens the advanced rows', async () => {
  expect(
    row('JEV_CONCURRENCY').querySelector<HTMLButtonElement>('[aria-label="增加同時送出的分類請求"]')!.disabled,
  ).toBe(true);
  const m = row('SPLIT_MODEL').querySelector<HTMLInputElement>('input')!;
  m.value = 'x/y';
  m.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  expect(bar()).toContain('切分單位');
  row('SPLIT_MODEL').querySelector<HTMLButtonElement>('[data-reset]')!.click();
  flushSync();
  expect(m.value).toBe('anthropic/claude-haiku-5.5');
  expect(bar()).toBe('沒有還沒儲存的變更。');
  expect(target.querySelector('[data-setting="CHUNK_SECONDS"]')).toBeNull();
  q<HTMLButtonElement>('#advanced-toggle').click();
  await tick();
  expect(q('#advanced-toggle').getAttribute('aria-expanded')).toBe('true');
  expect(row('CHUNK_SECONDS').querySelector('.step-val')!.textContent).toContain('120');
});

test('全部恢復預設 puts every setting except the keys back to its default; it is saved only with 儲存設定', async () => {
  const key = q<HTMLInputElement>('[data-key="TYPESAFE_API_KEY"] input');
  key.value = 'ts-half-typed';
  key.dispatchEvent(new Event('input', { bubbles: true }));
  row('ANALYSIS_BATCH').querySelector<HTMLButtonElement>('[aria-label="增加每批句數"]')!.click();
  flushSync();
  q<HTMLButtonElement>('#settings-reset-all').click();
  flushSync();
  expect(row('JEV_CONCURRENCY').querySelector('.step-val')!.textContent).toContain('8');
  expect(row('ANALYSIS_BATCH').querySelector('.step-val')!.textContent).toContain('20');
  expect(key.value).toBe('');
  expect(bar()).toBe('1 項變更還沒儲存：同時送出的分類請求。');
  expect(q<HTMLButtonElement>('#settings-reset-all').disabled).toBe(true);
  expect(calls.some((x) => x.method === 'PUT')).toBe(false);
  q<HTMLButtonElement>('#settings-save').click();
  await vi.waitFor(() => expect(calls.some((x) => x.method === 'PUT')).toBe(true));
  expect(calls.find((x) => x.method === 'PUT')!.body).toEqual({ JEV_CONCURRENCY: 8 });
});

test('the save bar floats at the bottom only while there are unsaved changes; with none it is a plain row at the end', () => {
  const barEl = () => q('.save-bar');
  expect(barEl().dataset.floating).toBe('false');
  expect(barEl().classList.contains('floating')).toBe(false);
  // 沒有變更時按鈕還在（鍵盤還是走得到），只是不能存
  expect(q<HTMLButtonElement>('#settings-save').disabled).toBe(true);
  row('ANALYSIS_BATCH').querySelector<HTMLButtonElement>('[aria-label="增加每批句數"]')!.click();
  flushSync();
  expect(barEl().classList.contains('floating')).toBe(true);
  expect(q('.save-names').textContent).toBe('：每批句數。'); // 手機上浮著的列只寫數目，名稱藏起來
  expect(q<HTMLButtonElement>('#settings-save').disabled).toBe(false);
  row('ANALYSIS_BATCH').querySelector<HTMLButtonElement>('[aria-label="減少每批句數"]')!.click();
  flushSync();
  expect(barEl().classList.contains('floating')).toBe(false);
});
