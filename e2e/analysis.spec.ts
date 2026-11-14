// 分析（模擬模式）：開始、即時進度、取消、接續、重跑；統計；手動改類別；下載
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, resultsTab, startSite, stubYouTube, splitUnits } from './support.ts';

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
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await splitUnits(page); // 範例的講者已經有了：先切分單位，再到逐句分類
  return page.url().split('/runs/')[1];
}
// 分析做完會自動換到下一個沒做的步驟（政見摘要）：等逐句分類做完，再點回第 3 步看結果
const toResults = async (page: Page) => {
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  await page.click('[data-step="analysis"]');
};
const stats = (page: Page) => page.locator('#comp .comp-meta').allTextContents();

test('start shows live progress; cancel keeps the partial result; continue and restart finish it', async ({ page }) => {
  const errors = consoleErrors(page);
  await openSample(page);
  await expect(page.locator('#analyze-info')).toContainText('候選人發言共');
  await page.click('#analyze');
  await expect(page.locator('#progress')).toContainText(/分類中 \d+ \/ \d+ 句/);
  await expect(page.locator('#analyze')).toHaveCount(0); // 分析中只留「取消分析」
  await expect(page.locator('#cancel-analysis')).toBeVisible();
  await expect(page.locator('#step-banner [data-step="analysis"] .bc[data-state="running"]')).toHaveCount(1);
  await page.click('#cancel-analysis');
  await expect(page.locator('#analyze-error')).toContainText('已取消');
  await expect(page.locator('#analysis-interrupted')).toContainText('分類中斷');
  await expect(page.locator('#analyze')).toHaveText('開始分析'); // 接著做沒做完的
  await expect(page.locator('#redo-analysis')).toHaveText('重新分析'); // 從第 1 批重跑

  await page.click('#analyze');
  await expect(page.locator('#progress')).toBeVisible();
  await toResults(page);
  await expect(page.locator('#step-results .stale')).toHaveCount(0);
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  await expect(page.locator('table.matrix tbody tr')).toHaveCount(3);
  // 結果分三個分頁：先是統計，單位清單在「單位」
  await expect(page.locator('#results-tabs [role="tab"]')).toHaveText([/^統計$/, /^單位$/, /^討論點\s*\d+$/]);
  await expect(page.locator('#sentence-list')).toHaveCount(0);
  await resultsTab(page, 'units');
  await expect(page.locator('#sentence-list tbody tr').first()).toBeVisible();
  await expect(page.locator('#comp')).toHaveCount(0);

  // 重跑：結果先清掉，再重新出現
  await expect(page.locator('#to-summary')).toHaveText('下一步'); // 做完了：下一步和重新分析
  await page.click('#redo-analysis'); // 結果就在這一頁，重跑的按鈕也是
  await expect(page.locator('#progress')).toBeVisible();
  await expect(page.locator('#progress')).toHaveCount(0, { timeout: 30000 });
  await resultsTab(page, 'stats');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('a manual category change updates the statistics, is saved and survives a reload; the filters work', async ({ page }) => {
  await openSample(page);
  await page.click('#analyze');
  await toResults(page);
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  const before = await stats(page);
  await resultsTab(page, 'units');
  const row = page.locator('#sentence-list tbody tr').first();
  const sel = row.locator('select.fn-select');
  const was = await sel.inputValue();
  const to = was === 'attack' ? 'acclaim' : 'attack';
  await sel.selectOption(to);
  await resultsTab(page, 'stats');
  expect(await stats(page)).not.toEqual(before);
  await resultsTab(page, 'units');
  await page.waitForTimeout(900); // 存檔有 0.5 秒延遲
  await page.reload(); // 分頁記在網址：重新載入還是「單位」
  await expect(page).toHaveURL(/tab=units/);
  await expect(page.locator('#sentence-list tbody tr').first().locator('select.fn-select')).toHaveValue(to);
  // 篩選：只看攻擊
  await page.click('[data-filter-fn="attack"]');
  const fns = await page.locator('#sentence-list tbody select.fn-select').evaluateAll((els) => els.map((e) => (e as HTMLSelectElement).value));
  expect(fns.length).toBeGreaterThan(0);
  expect(new Set(fns)).toEqual(new Set(['attack']));
});

test('the sentence list shows and edits the details; the attack matrix follows and the edits survive a reload', async ({ page }) => {
  await openSample(page);
  await page.click('#analyze');
  await toResults(page);
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  // 攻擊矩陣在「統計」，單位清單在「單位」
  const matrix = async () => {
    await resultsTab(page, 'stats');
    const text = await page.locator('table.matrix').innerText();
    await resultsTab(page, 'units');
    return text;
  };
  const before = await matrix();
  await page.click('[data-filter-fn="attack"]');
  const row = page.locator('#sentence-list tbody tr').first();
  const id = await row.getAttribute('data-sentence');
  const target = row.locator('select[data-detail="target"]');
  await expect(target).toBeVisible();
  const was = await target.inputValue();
  // 攻擊對象改成「無」：這一句不再算進任何一格
  const to = was === 'none' ? (await target.locator('option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => o.value).find((v) => v !== 'none')))! : 'none';
  await target.selectOption(to);
  expect(await matrix()).not.toEqual(before);

  // 提問或陳述
  const act = row.locator('select[data-speech-act]');
  const actWas = await act.inputValue();
  const actTo = actWas === 'question' ? 'assertion' : 'question';
  await act.selectOption(actTo);

  await page.waitForTimeout(900); // 存檔有 0.5 秒延遲
  await page.reload();
  await page.click('[data-filter-fn="attack"]');
  const again = page.locator(`#sentence-list tbody tr[data-sentence="${id}"]`);
  await expect(again.locator('select[data-detail="target"]')).toHaveValue(to);
  await expect(again.locator('select[data-speech-act]')).toHaveValue(actTo);

  // 改類別：細項跟著換成防禦方式
  await page.click('[data-filter-fn="all"]'); // 篩選是「攻擊」：改了類別這一列就不在裡面了，先看全部
  const same = page.locator(`#sentence-list tbody tr[data-sentence="${id}"]`);
  await same.locator('select.fn-select').selectOption('defense');
  await expect(same.locator('select[data-detail]')).toHaveAttribute('data-detail', 'defenseType');
});

test('CSV and JSON exports download', async ({ page }) => {
  await openSample(page);
  await page.click('#analyze');
  await toResults(page);
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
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

// 範例資料自帶講者：講者那一步沒有換人點的操作，點一句也不會出現選單
test('a sample run opens with its fixed speakers and cannot be edited', async ({ page }) => {
  const errors = consoleErrors(page);
  const sample = JSON.parse(readFileSync('static/sample.json', 'utf8')) as { cues: unknown[] };
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const id = new URL(page.url()).pathname.split('/runs/')[1];
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(sample.cues.length);
  await expect(page.locator('[data-point], [data-first], #suggest')).toHaveCount(0);
  await page.locator('#transcript .line[data-i="3"] .txt').click();
  await expect(page.locator('#turn-menu')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// 手機（390 px）：步驟列只有一列；發言清單的每一列是一張卡片（時間、講者、類別一行，發言全寬，類別不會跑出畫面）；
// 有兩位以上候選人的卡片填滿一列；發佈是外框按鈕（openspec polish-layout）
test('on a phone the banner is one row and each unit of the list is a card; on a desktop the candidate cards fill the row', async ({ page }) => {
  const errors = consoleErrors(page);
  await openSample(page);
  await page.click('#analyze');
  await toResults(page);
  // 桌面：三位候選人三欄，在同一列
  const tops = await page.locator('#comp .comp-card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await expect(page.locator('#publish')).toHaveClass(/\boutline\b/);
  await expect(page.locator('#to-summary')).toHaveClass(/\bprimary\b/);

  await page.setViewportSize({ width: 390, height: 844 });
  const banner = (await page.locator('#step-banner').boundingBox())!;
  expect(banner.height).toBeLessThan(70);
  expect(banner.x + banner.width).toBeLessThanOrEqual(390);
  await expect(page.locator('#step-banner .bstep.open .blabel')).toBeVisible();
  await expect(page.locator('#step-banner .bstep:not(.open) .blabel').first()).toBeHidden();
  await expect(page.locator('[data-step="units"]')).toHaveAttribute('aria-label', /切分單位/);
  // 三個分頁在一列裡，不超出畫面
  const tabs = (await page.locator('#results-tabs').boundingBox())!;
  expect(tabs.x + tabs.width).toBeLessThanOrEqual(390);
  await resultsTab(page, 'units');
  // 卡片：類別在畫面裡、和時間同一行；發言差不多是全寬
  const row = page.locator('#sentence-list tbody tr[data-sentence]').first();
  await row.scrollIntoViewIfNeeded();
  const time = (await row.locator('td.time-cell').boundingBox())!;
  const cat = (await row.locator('td.cat-cell').boundingBox())!;
  const text = (await row.locator('td.text-cell').boundingBox())!;
  expect(cat.x + cat.width).toBeLessThanOrEqual(390);
  expect(Math.abs(cat.y + cat.height / 2 - (time.y + time.height / 2))).toBeLessThan(12);
  expect(text.y).toBeGreaterThan(time.y + time.height - 1);
  expect(text.width).toBeGreaterThan(280);
  await expect(page.locator('#sentence-list thead')).toBeHidden();
  // 細項和提問／陳述還在，可以改
  await expect(row.locator('select.fn-select')).toBeVisible();
  await expect(row.locator('select[data-speech-act]')).toBeVisible();
  // 頁面不會左右捲
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
