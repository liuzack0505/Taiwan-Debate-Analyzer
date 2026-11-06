// 舊的紀錄都還能打開：貼上的逐字稿（舊的模型切分講者、第 1 版句子單位）、YouTube 字幕（第 2 版）、
// 本機語音轉文字（Whisper，還沒分析）、雲端辨識（第 3 版）。資料夾在測試開始時依舊格式寫出來（old-runs-fixtures.ts）
import { expect, test, type Page } from '@playwright/test';
import { ID, sample, writeOldRuns } from './old-runs-fixtures.ts';
import { consoleErrors, Fakes, startSite, stubYouTube, unitsThenAnalysis } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
let expected: Record<string, number> = {};

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes);
  expected = writeOldRuns(site.dataDir);
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

async function open(page: Page, id: string) {
  const errors = consoleErrors(page);
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(sample.cues.length);
  return errors;
}
// 清單一次顯示 20 句：總數看「顯示 n / 總數 句」
const total = (page: Page) => page.locator('#sentence-count');
const toResults = (page: Page) => page.click('[data-step="analysis"]');

test('a pasted run with the old model split and a v1 analysis opens as saved', async ({ page }) => {
  const errors = await open(page, ID.paste);
  await expect(page.locator('#player-wrap')).toHaveCount(0);
  await expect(page.locator('#cand-chips .chip:not(.add)')).toHaveCount(3);
  await expect(page.locator('#transcript .turn')).not.toHaveCount(1); // 講者照存的
  await toResults(page);
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  await expect(total(page)).toHaveText(new RegExp(`/ ${expected.paste} 句$`));
  expect(errors).toEqual([]);
});

test('a caption run with a v2 analysis opens with its predicted punctuation and results', async ({ page }) => {
  const errors = await open(page, ID.caption);
  await expect(page.locator('.fake-player')).toBeVisible();
  await expect(page.locator('#transcript .line[data-i="2"] .txt')).toHaveText(/。$/); // Jev 預測的標點只顯示在畫面上
  await toResults(page);
  await expect(total(page)).toHaveText(new RegExp(`/ ${expected.caption} 句$`));
  expect(errors).toEqual([]);
});

test('a Whisper run without an analysis opens, and its unpunctuated transcript cannot start a new analysis', async ({ page }) => {
  const errors = await open(page, ID.whisper);
  await page.click('[data-step="source"]');
  await expect(page.locator('#source-meta')).toContainText('語音轉文字（機器辨識，可能有錯字）');
  await expect(page.locator('#step-results')).toHaveCount(0);
  await unitsThenAnalysis(page); // 先切分單位（模擬模式：一句一個單位）
  await page.click('#analyze');
  await expect(page.locator('#analyze-error')).toContainText('沒有標點');
  expect(errors).toEqual([]);
});

test('a cloud run with a v3 analysis opens with its results', async ({ page }) => {
  const errors = await open(page, ID.cloud);
  await page.click('[data-step="source"]');
  await expect(page.locator('#source-meta')).toContainText('雲端語音辨識');
  await page.click('[data-step="speakers"]');
  await toResults(page);
  await expect(total(page)).toHaveText(new RegExp(`/ ${expected.cloud} 句$`));
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('a sample run opens with its fixed speakers and cannot be edited', async ({ page }) => {
  const errors = await open(page, ID.sample);
  await expect(page.locator('[data-point], [data-first], #suggest')).toHaveCount(0);
  await page.locator('#transcript .line[data-i="3"] .txt').click();
  await expect(page.locator('#turn-menu')).toHaveCount(0);
  expect(errors).toEqual([]);
});
