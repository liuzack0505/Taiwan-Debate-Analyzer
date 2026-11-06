// 首頁的卡片；每一筆分析有自己的網址 /runs/<id>，步驟在 ?step=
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

test('home lists a tile for each run, newest first; a tile opens the run at its address, and the back button returns', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await expect(page.locator('.tile')).toHaveCount(2);
  expect(await page.locator('.tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-run')))).toEqual([ids[1], ids[0]]); // 新的在前
  await expect(page.locator('#step-banner')).toHaveCount(0); // 首頁不顯示任何一筆
  await page.click(`[data-run="${ids[0]}"]`);
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}`);
  await expect(page.locator('#step-banner')).toBeVisible();
  await page.click('[data-step="speakers"]');
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('.step-head .crumb')).toContainText('第一場');
  await page.goBack();
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}`);
  await page.goBack();
  await expect(page).toHaveURL(`${site.url}/`);
  await expect(page.locator('#step-banner')).toHaveCount(0);
  await page.click(`[data-run="${ids[1]}"]`);
  await page.click('[data-step="speakers"]');
  await expect(page.locator('.step-head .crumb')).toContainText('第二場');
  expect(errors).toEqual([]);
});

test('loading the address directly opens the run, and a reload keeps the step', async ({ page }) => {
  await page.goto(`${site.url}/runs/${ids[1]}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('.step-head .crumb')).toContainText('第二場');
  await page.reload();
  await expect(page).toHaveURL(`${site.url}/runs/${ids[1]}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('.step-head .crumb')).toContainText('第二場');
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'speakers');
});

test('without ?step= the first step that is not done is shown (the unit step for a run with speakers)', async ({ page }) => {
  await page.goto(`${site.url}/runs/${ids[0]}`);
  await expect(page.locator('#step-units')).toBeVisible();
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'units');
  await page.goto(`${site.url}/runs/${ids[0]}?step=nope`); // 不認得的步驟：同樣看第一個沒做完的
  await expect(page.locator('#step-units')).toBeVisible();
});

test('an unknown or malformed id says the run was not found and links to the home page', async ({ page }) => {
  await page.goto(`${site.url}/runs/00000000-0000-4000-8000-000000000000`);
  await expect(page.locator('#open-error')).toContainText('找不到這筆分析');
  await expect(page.locator('#step-banner')).toHaveCount(0);
  await page.click('#open-error a[href="/"]');
  await expect(page).toHaveURL(`${site.url}/`);
  await expect(page.locator(`[data-run="${ids[0]}"]`)).toBeVisible();
  await page.goto(`${site.url}/runs/not-a-uuid`);
  await expect(page.locator('#open-error')).toContainText('格式不對');
});
