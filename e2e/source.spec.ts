// 來源表單：找候選人 → 修改 → 開始轉錄 → 逐字稿；重新整理看得到進度；取消；範例資料；空的網址
import { expect, test } from '@playwright/test';
import { consoleErrors, Fakes, sleep, startSite, stubYouTube } from './support.ts';

const URL_OK = 'https://www.youtube.com/watch?v=abcdefghijk';
let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
let longSite: Awaited<ReturnType<typeof startSite>>; // 7 段的音訊，取消和重新整理用

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes);
  longSite = await startSite(fakes, { seconds: 850 });
});
test.afterAll(async () => {
  await site?.stop();
  await longSite?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => {
  fakes.reset();
  await stubYouTube(page);
});

test('find candidates, edit them, transcribe: the run opens at its own address with the transcript', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await expect(page.locator('#load')).toBeHidden(); // 還沒找候選人，沒有「開始轉錄」
  await page.fill('#yt-url', URL_OK);
  await page.click('#find-cands');
  await expect(page.locator('#pre-cands')).toBeVisible();
  await expect(page.locator('#load-status')).toContainText('找到 3 位候選人和主持人');
  expect(await page.locator('#pre-rows .pre-name').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual(['林志明', '陳美玲', '張建國']);
  await expect(page.locator('#pre-moderator')).toHaveValue('王大明');
  expect(fakes.audio.length).toBe(0); // 只讀了標題和說明

  // 改：刪掉陳美玲、改張建國的號次、加一位、改主持人
  await page.click('#pre-rows [data-del="1"]');
  await page.locator('#pre-rows .pre-num').nth(1).fill('9');
  await page.click('#pre-add');
  await page.locator('#pre-rows .pre-name').last().fill('手動加的人');
  await page.fill('#pre-moderator', '李主持');
  await expect(page.locator('#load')).toHaveText('開始轉錄');
  await page.click('#load');

  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}$/);
  await expect(page.locator('#transcript .line').first()).toBeVisible();
  await expect(page.locator('#transcript .line')).toHaveText([/各位觀眾大家好，/, /今天談預算。/, /接下來請候選人發言。/]);
  await expect(page.locator('#cand-chips .chip:not(.add)')).toHaveCount(3);
  await expect(page.locator('#cand-chips')).toContainText('手動加的人');
  expect(fakes.audio.at(-1).provider.options.azure.phraseList.phrases).toEqual(['林志明', '張建國', '手動加的人', '李主持']);
  expect(fakes.chat.length).toBe(1); // 轉錄完找講者時沿用確認過的候選人，不再問模型
  await expect(page.locator('#runs .run-row.current')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('an empty URL shows an error; changing the URL drops the found candidates', async ({ page }) => {
  await page.goto(site.url + '/');
  await page.click('#find-cands');
  await expect(page.locator('#load-status')).toHaveText('請先貼上 YouTube 影片網址');
  await expect(page.locator('#load-status')).toHaveClass(/error/);
  await page.fill('#yt-url', URL_OK);
  await page.click('#find-cands');
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.fill('#yt-url', 'https://www.youtube.com/watch?v=zzzzzzzzzzz');
  await expect(page.locator('#pre-cands')).toBeHidden();
  await expect(page.locator('#load')).toBeHidden();
});

test('reload during a transcription shows the progress again, then the transcript', async ({ page }) => {
  fakes.audioDelay = 700;
  await page.goto(longSite.url + '/');
  await page.fill('#yt-url', URL_OK);
  await page.click('#find-cands');
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#load-status')).toContainText(/語音轉文字中 \d+ \/ 7 段/);
  await page.reload();
  await expect(page.locator('#load-status')).toContainText(/語音轉文字中 \d+ \/ 7 段/);
  await expect(page.locator('#runs .run-row.current .rs.running')).toHaveCount(1);
  await expect(page.locator('#transcript .line').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#load-status')).toContainText('讀到');
});

test('the cancel button stops a transcription', async ({ page }) => {
  fakes.audioDelay = 1500;
  await page.goto(longSite.url + '/');
  await page.fill('#yt-url', URL_OK);
  await page.click('#find-cands');
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.click('#load');
  await expect(page.locator('#load-status')).toContainText('語音轉文字中');
  await page.click('#cancel-transcribe');
  await expect(page.locator('#load-status')).toContainText('轉錄失敗：已取消');
  const sent = fakes.audio.length;
  await sleep(2000);
  expect(fakes.audio.length).toBe(sent);
  await expect(page.locator('#run-bar')).toContainText('失敗');
  await expect(page.locator('#resume')).toBeVisible(); // 可以從這一步繼續
});

test('the sample loads with its own candidates and speakers', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('[data-tab="sample"]');
  await expect(page.locator('#load')).toHaveText('載入範例');
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('#split-status')).toHaveText('範例資料自帶候選人和講者標記。');
  await expect(page.locator('#transcript .turn')).not.toHaveCount(1);
  expect(errors).toEqual([]);
});

test('starting another load while the candidates are being found does not show the first result', async ({ page }) => {
  fakes.chatDelay = 1500;
  await page.goto(site.url + '/');
  await page.fill('#yt-url', URL_OK);
  await page.click('#find-cands');
  await expect(page.locator('#load-status')).toContainText('正在讀影片的標題和說明');
  await page.click('[data-tab="sample"]');
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await sleep(2000); // 第一次的找候選人已經回來了
  expect(fakes.chat.length).toBe(1);
  await page.click('[data-tab="src"]');
  await expect(page.locator('#pre-cands')).toBeHidden();
});
