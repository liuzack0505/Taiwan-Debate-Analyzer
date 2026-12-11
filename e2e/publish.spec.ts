// 發佈到公開網站：確認、取消什麼都不複製、檔案出現在 examples 資料夾、改類別後「不是最新」、重新發佈、取消發佈
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube, splitUnits } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
const examples = path.join(mkdtempSync(path.join(tmpdir(), 'debate-examples-')), 'examples');

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes, { env: { ANALYSIS_BATCH: '200', EXAMPLES_DIR: examples } });
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

async function analysed(page: Page) {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await splitUnits(page);
  await expect(page.locator('#publish-control')).toHaveCount(0); // 還沒分析：沒有發佈控制項
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  await page.click('[data-step="analysis"]');
}
const index = () =>
  JSON.parse(readFileSync(path.join(examples, 'index.json'), 'utf8')) as { id: string; hash: string }[];

test('publish with a confirmation, see it out of date after a correction, publish again, unpublish', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await analysed(page);
  const id = page.url().split('/runs/')[1].split('?')[0];

  // 取消確認：什麼都沒複製
  await page.click('#publish');
  await expect(page.locator('#publish-ask')).toContainText('examples 資料夾');
  await page.click('#publish-no');
  await expect(page.locator('#publish-ask')).toHaveCount(0);
  expect(existsSync(path.join(examples, 'index.json'))).toBe(false);

  // 確認：資料包和索引出現
  await page.click('#publish');
  await page.click('#publish-ok');
  await expect(page.locator('#publish-state')).toContainText('已發佈');
  await expect(page.locator('#publish')).toHaveCount(0);
  expect(existsSync(path.join(examples, `${id}.json`))).toBe(true);
  const first = index();
  expect(first.map((e) => e.id)).toEqual([id]);

  // 改一句的類別：發佈的版本不是最新的
  await page.click('#results-tabs [data-tab="units"]');
  const sel = page.locator('#sentence-list tbody tr').first().locator('select.fn-select');
  const was = await sel.inputValue();
  const to = was === 'attack' ? 'acclaim' : 'attack';
  await sel.selectOption(to);
  await expect(page.locator('#publish-state')).toContainText('不是最新', { timeout: 10000 });
  await page.click('#publish'); // 重新發佈：不用再問
  await expect(page.locator('#publish-ask')).toHaveCount(0);
  await expect(page.locator('#publish-state')).not.toContainText('不是最新'); // 「不是最新」的字裡也有「已發佈」，要等它消失
  expect(index()[0].hash).not.toBe(first[0].hash);
  const bundle = JSON.parse(readFileSync(path.join(examples, `${id}.json`), 'utf8'));
  const firstSentence = Object.keys(bundle.labels)[0];
  expect(bundle.labels[firstSentence].function).toBe(to); // 手動修正過的類別

  // 取消發佈
  await page.click('#unpublish');
  await expect(page.locator('#publish')).toBeVisible();
  expect(existsSync(path.join(examples, `${id}.json`))).toBe(false);
  expect(index()).toEqual([]);
  expect(errors).toEqual([]);
});

test('a run whose analysis is not done has no publish control', async ({ page }) => {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page.locator('#step-units')).toBeVisible(); // 範例的講者已經有了，第一個沒做完的是切分單位
  await expect(page.locator('#publish-control')).toHaveCount(0);
});

test('correcting a detail in the sentence list also makes the published copy out of date, and the new bundle has it', async ({
  page,
}) => {
  await analysed(page);
  const id = page.url().split('/runs/')[1].split('?')[0];
  await page.click('#publish');
  await page.click('#publish-ok');
  await expect(page.locator('#publish-state')).toContainText('已發佈');
  await page.click('#results-tabs [data-tab="units"]');
  const row = page.locator('#sentence-list tbody tr:has(select[data-detail="topic"])').first();
  const sid = await row.getAttribute('data-sentence');
  const topic = row.locator('select[data-detail="topic"]');
  const to = (await topic.inputValue()) === 'policy' ? 'character' : 'policy';
  await topic.selectOption(to);
  await expect(page.locator('#publish-state')).toContainText('不是最新', { timeout: 10000 });
  await page.click('#publish');
  await expect(page.locator('#publish-state')).not.toContainText('不是最新');
  const bundle = JSON.parse(readFileSync(path.join(examples, `${id}.json`), 'utf8'));
  expect(bundle.labels[sid!].topic).toBe(to);
  expect(bundle.labels[sid!].hasEvidence).toBeUndefined();
});
