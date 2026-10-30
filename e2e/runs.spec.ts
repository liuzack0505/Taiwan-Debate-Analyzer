// 每一筆分析有自己的網址 /runs/<id>
import { expect, test } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
const ids: string[] = [];

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes);
  // 兩筆範例資料
  const sample = await (await fetch(site.url + '/sample.json')).json();
  const candidates = sample.candidates.map((c: { name: string; number?: number }, i: number) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
  for (const title of ['第一場', '第二場']) {
    const post = (m: string, u: string, b: unknown) => fetch(site.url + u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
    const id = (await post('POST', '/api/runs', { source: { kind: 'sample', title } })).run.id;
    await post('PUT', `/api/runs/${id}/transcript`, { title, cues: sample.cues });
    await post('PUT', `/api/runs/${id}/speakers`, { candidates, speakers: sample.speakers });
    ids.push(id);
  }
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

test('opening a run from the list changes the address, and the back button returns', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click(`[data-run="${ids[0]}"]`);
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator(`[data-run="${ids[0]}"]`)).toHaveClass(/current/);
  await page.click(`[data-run="${ids[1]}"]`);
  await expect(page).toHaveURL(`${site.url}/runs/${ids[1]}`);
  await expect(page.locator(`[data-run="${ids[1]}"]`)).toHaveClass(/current/);
  await expect(page.locator('#source-meta')).toContainText('第二場');
  await page.goBack();
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}`);
  await expect(page.locator('#source-meta')).toContainText('第一場');
  await page.goBack();
  await expect(page).toHaveURL(`${site.url}/`);
  await expect(page.locator('#step-speakers')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('loading the address directly opens the run, and a reload keeps it', async ({ page }) => {
  await page.goto(`${site.url}/runs/${ids[1]}`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('#source-meta')).toContainText('第二場');
  await page.reload();
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('#source-meta')).toContainText('第二場');
  await expect(page.locator(`[data-run="${ids[1]}"]`)).toHaveClass(/current/);
});

test('an unknown or malformed id says the run was not found and shows the run list', async ({ page }) => {
  await page.goto(`${site.url}/runs/00000000-0000-4000-8000-000000000000`);
  await expect(page.locator('#open-error')).toContainText('找不到這筆分析');
  await expect(page.locator(`[data-run="${ids[0]}"]`)).toBeVisible();
  await expect(page.locator('#step-speakers')).toHaveCount(0);
  await page.goto(`${site.url}/runs/not-a-uuid`);
  await expect(page.locator('#open-error')).toContainText('格式不對');
  await expect(page.locator(`[data-run="${ids[0]}"]`)).toBeVisible();
});
