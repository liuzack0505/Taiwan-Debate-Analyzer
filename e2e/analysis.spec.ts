// 分析（模擬模式）：開始、即時進度、取消、接續、重跑；統計；手動改類別；下載
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes, { env: { ANALYSIS_BATCH: '5', ANALYSIS_BATCH_DELAY_MS: '250' } });
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

async function openSample(page: Page) {
  await page.goto(site.url + '/');
  await page.click('[data-tab="sample"]');
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  return page.url().split('/runs/')[1];
}
const stats = (page: Page) => page.locator('#comp .comp-meta').allTextContents();

test('start shows live progress; cancel keeps the partial result; continue and restart finish it', async ({ page }) => {
  const errors = consoleErrors(page);
  await openSample(page);
  await expect(page.locator('#analyze-info')).toContainText('候選人發言共');
  await page.click('#analyze');
  await expect(page.locator('#progress')).toContainText(/分類中 \d+ \/ \d+ 句/);
  await expect(page.locator('#analyze')).toBeDisabled();
  await expect(page.locator('#run-bar')).toContainText('分類進行中');
  await page.click('#cancel-analysis');
  await expect(page.locator('#analyze-error')).toContainText('已取消');
  await expect(page.locator('#step-results .stale')).toContainText('分析還沒完成');
  await expect(page.locator('#run-bar #continue-analysis')).toBeVisible();

  await page.click('#run-bar #continue-analysis');
  await expect(page.locator('#progress')).toBeVisible();
  await expect(page.locator('#step-results .stale')).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  await expect(page.locator('table.matrix tbody tr')).toHaveCount(3);
  await expect(page.locator('#sentence-list tbody tr').first()).toBeVisible();
  await expect(page.locator('#analyze-error')).toHaveText('');

  // 重跑：結果先清掉，再重新出現
  await page.click('#analyze');
  await expect(page.locator('#progress')).toBeVisible();
  await expect(page.locator('#comp .comp-name')).toHaveCount(3, { timeout: 30000 });
  await expect(page.locator('#progress')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a manual category change updates the statistics, is saved and survives a reload; the filters work', async ({ page }) => {
  await openSample(page);
  await page.click('#analyze');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3, { timeout: 30000 });
  const before = await stats(page);
  const row = page.locator('#sentence-list tbody tr').first();
  const sel = row.locator('select.fn-select');
  const was = await sel.inputValue();
  const to = was === 'attack' ? 'acclaim' : 'attack';
  await sel.selectOption(to);
  await expect(row).toContainText('已手動修正');
  expect(await stats(page)).not.toEqual(before);
  await page.waitForTimeout(900); // 存檔有 0.5 秒延遲
  await page.reload();
  await expect(page.locator('#sentence-list tbody tr').first().locator('select.fn-select')).toHaveValue(to);
  await expect(page.locator('#sentence-list tbody tr').first()).toContainText('已手動修正');
  // 篩選：只看攻擊
  await page.selectOption('[data-filter="fn"]', 'attack');
  const fns = await page.locator('#sentence-list tbody select.fn-select').evaluateAll((els) => els.map((e) => (e as HTMLSelectElement).value));
  expect(fns.length).toBeGreaterThan(0);
  expect(new Set(fns)).toEqual(new Set(['attack']));
});

test('CSV and JSON exports download', async ({ page }) => {
  await openSample(page);
  await page.click('#analyze');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3, { timeout: 30000 });
  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('[data-export="csv"]')]);
  expect(csv.suggestedFilename()).toBe('debate-analysis.csv');
  const text = readFileSync(await csv.path(), 'utf8');
  expect(text.split('\r\n')[0]).toContain('function_model');
  expect(text.split('\r\n').length).toBeGreaterThan(20);
  const [json] = await Promise.all([page.waitForEvent('download'), page.click('[data-export="json"]')]);
  expect(json.suggestedFilename()).toBe('debate-analysis.json');
  const data = JSON.parse(readFileSync(await json.path(), 'utf8'));
  expect(data.candidates.length).toBe(3);
  expect(data.sentences.length).toBeGreaterThan(20);
});
