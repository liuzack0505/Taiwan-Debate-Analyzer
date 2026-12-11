// 政見摘要（第五個步驟）：分析完成後按鈕、進度、結果和依據的句子、分類改過後過時、重跑分析後消失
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
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 }); // 做完自動換到政見摘要這一步
}

test('make the summary, check an idea against its sentences, see it go out of date after a category fix, and lose it when the analysis is redone', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await analysedSample(page);

  // 分析完成後，第五個步驟是「政見摘要」，還沒做
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'summary'); // 分析做完，下一步就是政見摘要
  await expect(page.locator('.summary-cand')).toHaveCount(0);

  fakes.summaryDelay = 400;
  await page.click('#start-summary');
  await expect(page.locator('#summary-progress')).toContainText(/第 \d \/ 3 位候選人/);
  await expect(page.locator('#step-banner [data-step="summary"] .bc[data-state="running"]')).toHaveCount(1);
  await expect(page.locator('.summary-cand').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#redo-summary')).toHaveText('重新產生', { timeout: 30000 });
  await expect(page.locator('#start-summary')).toHaveCount(0); // 做完了：只剩重新產生
  await expect(page.locator('#step-banner .bc[data-state="done"]')).toHaveCount(4); // 前四步都做完了（打勾），現在看的是第 5 步政見摘要

  const directions = page.locator('.direction');
  expect(await directions.count()).toBeGreaterThan(0);
  await expect(directions.first().locator('h4')).toHaveText('交通');
  await expect(directions.first().locator('.idea-text').first()).toHaveText('興建捷運綠線');
  expect(fakes.summaries.length).toBeGreaterThan(0);
  expect(fakes.summaries.every((m) => /候選人：/.test(m))).toBe(true);

  // 每項主張有一個時間（依據的第一句）
  const idea = page.locator('.idea').first();
  await expect(idea.locator('.ts')).toHaveText(/\d+:\d\d/);

  // 重新整理頁面：存好的摘要還在
  await page.reload();
  await page.click('[data-step="summary"]'); // 全部做完，重新載入先看到分析結果
  await expect(page.locator('.direction').first()).toBeVisible();
  await expect(page.locator('[data-stale]')).toHaveCount(0);

  // 把一句被送去摘要的句子改成「攻擊」（在逐句分類這一頁的逐句清單）：摘要過時（用時間按鈕的 data-seek 找到那一句）
  const at = await page.locator('.idea .ts').first().getAttribute('data-seek');
  await page.click('[data-step="analysis"]');
  await expect(page.locator('#policy-summary')).toHaveCount(0); // 逐句分類這一頁沒有政見摘要
  await page.click('#results-tabs [data-tab="units"]');
  const row = page.locator(`#sentence-list tbody tr:has(button.ts[data-seek="${at}"])`).first();
  while ((await row.count()) === 0 && (await page.locator('#sentence-more').isVisible()))
    await page.click('#sentence-more');
  await row.locator('select.fn-select').selectOption('attack');
  await page.click('[data-step="summary"]');
  await expect(page.locator('[data-stale]').first()).toHaveText('可能已過時');
  await expect(page.locator('.direction').first()).toBeVisible(); // 舊的摘要還在

  // 重新產生：不再過時
  await page.click('#redo-summary');
  await expect(page.locator('#summary-progress')).toBeVisible(); // 先看到進度，再等它做完
  await expect(page.locator('#summary-progress')).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator('#redo-summary')).toBeVisible();
  await expect(page.locator('[data-stale]')).toHaveCount(0);

  // 重跑分析：摘要消失，步驟回到「還沒做」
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
  await expect(page.locator('#step-banner .bc[data-state="todo"]')).toHaveCount(0); // 摘要是現在這一步，其他都做完了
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
  expect(await page.locator('#comp .comp-meta').allTextContents()).toEqual(before); // 統計沒有變
  await page.click('[data-step="summary"]');
  fakes.summaryDelay = 0;
  await page.click('#start-summary');
  await expect(page.locator('.direction').first()).toBeVisible({ timeout: 30000 });
});
