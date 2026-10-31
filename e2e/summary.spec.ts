// 政見摘要（第四個步驟）：分析完成後按鈕、進度、結果和依據的句子、分類改過後過時、重跑分析後消失
import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes, { env: { ANALYSIS_BATCH: '200' } });
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => {
  fakes.reset();
  await stubYouTube(page);
});

async function analysedSample(page: Page) {
  await page.goto(site.url + '/');
  await page.click('[data-tab="sample"]');
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await page.click('#analyze');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3, { timeout: 30000 });
}

test('make the summary, check an idea against its sentences, see it go out of date after a category fix, and lose it when the analysis is redone', async ({ page }) => {
  const errors = consoleErrors(page);
  await analysedSample(page);

  // 分析完成後，第四個步驟是「政見摘要」，還沒做
  await expect(page.locator('#run-bar')).toContainText('下一步是「政見摘要」');
  await expect(page.locator('#policy-summary')).toContainText('OpenRouter');
  await expect(page.locator('.summary-cand')).toHaveCount(0);

  fakes.summaryDelay = 400;
  await page.click('#start-summary');
  await expect(page.locator('#summary-progress')).toContainText(/第 \d \/ 3 位候選人/);
  await expect(page.locator('#run-bar')).toContainText('政見摘要進行中');
  await expect(page.locator('.summary-cand').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#start-summary')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#run-bar')).toHaveCount(0); // 四個步驟都做完了

  const directions = page.locator('.direction');
  expect(await directions.count()).toBeGreaterThan(0);
  await expect(directions.first().locator('h5')).toHaveText('交通');
  await expect(directions.first().locator('.idea-text').first()).toHaveText('興建捷運綠線');
  expect(fakes.summaries.length).toBeGreaterThan(0);
  expect(fakes.summaries.every((m) => /候選人：/.test(m))).toBe(true);

  // 依據的句子：看原句
  const idea = page.locator('.idea').first();
  await expect(idea.locator('.ts').first()).toHaveText(/\d+:\d\d/);
  await idea.locator('[data-toggle]').click();
  await expect(idea.locator('[data-cite]').first()).not.toBeEmpty();

  // 重新整理頁面：存好的摘要還在
  await page.reload();
  await expect(page.locator('.direction').first()).toBeVisible();
  await expect(page.locator('#summary-stale')).toHaveCount(0);

  // 把一句被送去摘要的句子改成「攻擊」：摘要過時
  const cited = (await page.locator('.idea').first().locator('[data-toggle]').count()) ? await page.locator('.idea').first().locator('.ts').first().textContent() : null;
  expect(cited).toBeTruthy();
  const row = page.locator('#sentence-list tbody tr').filter({ hasText: cited! }).first();
  await row.locator('select.fn-select').selectOption('attack');
  await expect(page.locator('#summary-stale')).toContainText('可能已過時');
  await expect(page.locator('[data-stale]').first()).toBeVisible();
  await expect(page.locator('.direction').first()).toBeVisible(); // 舊的摘要還在

  // 重新產生：不再過時
  await page.click('#summary-stale button');
  await expect(page.locator('#summary-progress')).toBeVisible(); // 先看到進度，再等它做完
  await expect(page.locator('#summary-progress')).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator('#start-summary')).toBeVisible();
  await expect(page.locator('#summary-stale')).toHaveCount(0);

  // 重跑分析：摘要消失，步驟回到「還沒做」
  await page.click('#analyze');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3, { timeout: 30000 });
  await expect(page.locator('.summary-cand')).toHaveCount(0);
  await expect(page.locator('#run-bar')).toContainText('下一步是「政見摘要」');
  expect(errors).toEqual([]);
});

test('cancelling a running summary leaves the analysis as it was and the step can be started again', async ({ page }) => {
  await analysedSample(page);
  fakes.summaryDelay = 1500;
  const before = await page.locator('#comp .comp-meta').allTextContents();
  await page.click('#start-summary');
  await expect(page.locator('#summary-progress')).toBeVisible();
  await page.click('#cancel-summary');
  await expect(page.locator('#start-summary, #retry-summary').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#summary-error')).toContainText('已取消');
  expect(await page.locator('#comp .comp-meta').allTextContents()).toEqual(before); // 統計沒有變
  fakes.summaryDelay = 0;
  await page.click('#start-summary, #restart-summary');
  await expect(page.locator('.direction').first()).toBeVisible({ timeout: 30000 });
});
