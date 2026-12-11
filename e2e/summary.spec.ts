import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube, splitUnits } from './support.ts';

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
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await splitUnits(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
}

test('make the summary, check an idea against its sentences, see it go out of date after a category fix, and lose it when the analysis is redone', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await analysedSample(page);

  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'summary');
  await expect(page.locator('.summary-cand')).toHaveCount(0);

  fakes.summaryDelay = 400;
  await page.click('#start-summary');
  await expect(page.locator('#summary-progress')).toContainText(/第 \d \/ 3 位候選人/);
  await expect(page.locator('#step-banner [data-step="summary"] .bc[data-state="running"]')).toHaveCount(1);
  await expect(page.locator('.summary-cand').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#redo-summary')).toHaveText('重新產生', { timeout: 30000 });
  await expect(page.locator('#start-summary')).toHaveCount(0);
  await expect(page.locator('#step-banner .bc[data-state="done"]')).toHaveCount(4);

  const directions = page.locator('.direction');
  expect(await directions.count()).toBeGreaterThan(0);
  await expect(directions.first().locator('h4')).toHaveText('交通');
  await expect(directions.first().locator('.idea-text').first()).toHaveText('興建捷運綠線');
  expect(fakes.summaries.length).toBeGreaterThan(0);
  expect(fakes.summaries.every((m) => /候選人：/.test(m))).toBe(true);

  const idea = page.locator('.idea').first();
  await expect(idea.locator('.ts')).toHaveText(/\d+:\d\d/);

  await page.reload();
  await page.click('[data-step="summary"]'); // 全部做完，重新載入先看到分析結果
  await expect(page.locator('.direction').first()).toBeVisible();
  await expect(page.locator('[data-stale]')).toHaveCount(0);

  const at = await page.locator('.idea .ts').first().getAttribute('data-seek');
  await page.click('[data-step="analysis"]');
  await expect(page.locator('#policy-summary')).toHaveCount(0);
  await page.click('#results-tabs [data-tab="units"]');
  const row = page.locator(`#sentence-list tbody tr:has(button.ts[data-seek="${at}"])`).first();
  while ((await row.count()) === 0 && (await page.locator('#sentence-more').isVisible()))
    await page.click('#sentence-more');
  await row.locator('select.fn-select').selectOption('attack');
  await page.click('[data-step="summary"]');
  await expect(page.locator('[data-stale]').first()).toHaveText('可能已過時');
  await expect(page.locator('.direction').first()).toBeVisible();

  await page.click('#redo-summary');
  await expect(page.locator('#summary-progress')).toBeVisible();
  await expect(page.locator('#summary-progress')).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator('#redo-summary')).toBeVisible();
  await expect(page.locator('[data-stale]')).toHaveCount(0);

  await page.click('[data-step="analysis"]');
  await page.click('#redo-analysis');
  await page.click('#redo-ok'); // 政見摘要做完了：要先問
  // 分析一開始重跑，舊的摘要就要清掉，不用等分析做完
  await page.click('[data-step="summary"]');
  await expect(page.locator('.summary-cand')).toHaveCount(0);
  await page.click('[data-step="analysis"]');
  await expect(page.locator('#progress')).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  await page.click('[data-step="summary"]');
  await expect(page.locator('.summary-cand')).toHaveCount(0);
  await expect(page.locator('#step-banner .bc[data-state="todo"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('cancelling a running summary leaves the analysis as it was and the step can be started again', async ({
  page,
}) => {
  await analysedSample(page);
  fakes.summaryDelay = 1500;
  await page.click('[data-step="analysis"]');
  const before = await page.locator('#comp .comp-meta').allTextContents();
  await page.click('[data-step="summary"]');
  await page.click('#start-summary');
  await expect(page.locator('#summary-progress')).toBeVisible();
  await page.click('#cancel-summary');
  await expect(page.locator('#start-summary, #redo-summary').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#summary-error')).toContainText('已取消');
  await page.click('[data-step="analysis"]');
  expect(await page.locator('#comp .comp-meta').allTextContents()).toEqual(before);
  await page.click('[data-step="summary"]');
  fakes.summaryDelay = 0;
  await page.click('#start-summary');
  await expect(page.locator('.direction').first()).toBeVisible({ timeout: 30000 });
});
