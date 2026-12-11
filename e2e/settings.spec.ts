// 設定頁：從頁首打開；改了會在下面那條列出來；改回原值就不算；存了寫進 .env（測試用暫存的檔），重新載入還在
import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { consoleErrors, Fakes, startSite } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
const envFile = path.join(mkdtempSync(path.join(tmpdir(), 'debate-e2e-settings-')), '.env');

test.beforeAll(async () => {
  writeFileSync(envFile, '# 測試用設定\nDATA_DIR=./data\n');
  fakes = await new Fakes().start();
  site = await startSite(fakes, { env: { SETTINGS_ENV_FILE: envFile } });
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});

test('the header opens the settings; a change shows in the bar, changing it back drops it, and a save goes to .env and survives a reload', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('.head-nav a[href="/settings"]');
  await expect(page).toHaveURL(site.url + '/settings');
  await expect(page.locator('.head-nav a[aria-current="page"]')).toHaveText('設定');
  await expect(page.locator('#step-banner')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('設定');
  const batch = page.locator('[data-setting="ANALYSIS_BATCH"]');
  await expect(batch.locator('.step-val')).toContainText('20');
  await expect(page.locator('[data-key="OPENROUTER_API_KEY"] [data-chip]')).toHaveText('已設定');
  await expect(page.locator('[data-key="OPENROUTER_API_KEY"] input')).toHaveValue('');

  await batch.getByRole('button', { name: '增加每批句數' }).click();
  await expect(page.locator('#save-summary')).toContainText('1 項變更還沒儲存：每批句數。');
  await batch.getByRole('button', { name: '減少每批句數' }).click();
  await expect(page.locator('#save-summary')).toContainText('沒有還沒儲存的變更。');
  await expect(batch.locator('.step-val')).toContainText('20');

  for (let i = 0; i < 10; i++) await batch.getByRole('button', { name: '增加每批句數' }).click();
  await page.click('#settings-save');
  await expect(page.locator('#save-summary')).toContainText('沒有還沒儲存的變更。');
  expect(readFileSync(envFile, 'utf8')).toBe('# 測試用設定\nDATA_DIR=./data\nANALYSIS_BATCH=30\n');
  await page.reload();
  await expect(page.locator('[data-setting="ANALYSIS_BATCH"] .step-val')).toContainText('30');
  expect(errors).toEqual([]);
});

test('the side list jumps to each section with its title below the site header', async ({ page }) => {
  await page.goto(site.url + '/settings');
  await page.waitForSelector('[data-key="OPENROUTER_API_KEY"]');
  const headerBottom = await page
    .locator('header')
    .first()
    .evaluate((h) => h.getBoundingClientRect().bottom);
  for (const id of ['pipeline', 'keys', 'models']) {
    await page.click(`.settings-toc a[href="#${id}"]`);
    await expect
      .poll(() => page.locator(`#${id} h2`).evaluate((h) => Math.round(h.getBoundingClientRect().top)))
      .toBeGreaterThan(headerBottom);
    await expect
      .poll(() => page.locator(`#${id} h2`).evaluate((h) => Math.round(h.getBoundingClientRect().top)))
      .toBeLessThan(200);
  }
});

// 手機：沒有變更時，儲存列不浮在畫面上（在頁面最後）；有變更才浮在下面，而且只有一行；鍵盤走得到（openspec polish-layout）
test('on a phone the save bar floats only with unsaved changes and is one line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(site.url + '/settings');
  await page.waitForSelector('[data-key="OPENROUTER_API_KEY"]');
  const bar = page.locator('.save-bar');
  await expect(bar).toHaveAttribute('data-floating', 'false');
  expect((await bar.boundingBox())!.y).toBeGreaterThan(844); // 在頁面最後，不在第一個畫面裡
  await page.locator('[data-setting="ANALYSIS_BATCH"]').getByRole('button', { name: '增加每批句數' }).click();
  await expect(bar).toHaveAttribute('data-floating', 'true');
  const row = (await page.locator('.save-bar .save-row').boundingBox())!;
  expect(row.y + row.height).toBeLessThanOrEqual(844);
  expect(row.height).toBeLessThan(72);
  await expect(page.locator('#save-summary')).toContainText('1 項變更還沒儲存');
  await page.locator('#settings-save').focus();
  await expect(page.locator('#settings-save')).toBeFocused();
  await page.locator('[data-setting="ANALYSIS_BATCH"]').getByRole('button', { name: '減少每批句數' }).click();
  await expect(bar).toHaveAttribute('data-floating', 'false');
});
