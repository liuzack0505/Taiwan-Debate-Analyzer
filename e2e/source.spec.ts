// 首頁的網址表單 → 新分析頁自己找候選人 → 修改 → 開始轉錄 → 逐字稿；重新整理看得到進度；取消；範例資料；空的網址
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

const start = async (page: import('@playwright/test').Page, base: string) => {
  await page.goto(base + '/');
  await page.fill('#yt-url', URL_OK);
  await page.click('#start');
  await expect(page).toHaveURL(/\/new\?url=/);
};

test('home form opens the new analysis page, which finds the candidates by itself; edit them, transcribe: the run opens at its own address with the transcript', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await start(page, site.url);
  await expect(page.locator('#step-banner [data-step="source"][aria-current="step"]')).toBeVisible();
  await expect(page.locator('#pre-cands')).toBeVisible(); // 沒有按任何按鈕，候選人自己找出來
  await expect(page.locator('#load-status')).toContainText('找到 3 位候選人和主持人');
  expect(
    await page.locator('#pre-rows .pre-name').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value)),
  ).toEqual(['林志明', '陳美玲', '張建國']);
  expect(fakes.audio.length).toBe(0); // 只讀了標題和說明
  expect(fakes.chat.length).toBe(1);

  // 改：刪掉陳美玲、改張建國的號次、加一位
  await page.click('#pre-rows [data-del="1"]');
  await page.locator('#pre-rows .pre-num').nth(1).fill('9');
  await page.click('#pre-add');
  await page.locator('#pre-rows .pre-name').last().fill('手動加的人');
  await expect(page.locator('#load')).toHaveText('開始轉錄');
  await page.click('#load');

  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}$/);
  await expect(page.locator('#transcript .line').first()).toBeVisible();
  await expect(page.locator('#transcript .line')).toHaveText([
    /各位觀眾大家好，/,
    /今天談預算。/,
    /接下來請候選人發言。/,
  ]);
  await expect(page.locator('#cand-chips .chip:not(.add)')).toHaveCount(3);
  await expect(page.locator('#cand-chips')).toContainText('手動加的人');
  expect(fakes.audio.at(-1).provider.options.azure.phraseList.phrases).toEqual([
    '林志明',
    '張建國',
    '手動加的人',
    '王大明',
  ]);
  expect(fakes.chat.length).toBe(1); // 轉錄完找講者時沿用確認過的候選人，不再問模型
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="done"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('new analysis page: numbers are filled in by themselves, a new row gets the next free number, and dragging a row by its circle changes the order', async ({
  page,
}) => {
  await start(page, site.url);
  await expect(page.locator('#pre-cands')).toBeVisible();
  const names = () =>
    page.locator('#pre-rows .pre-name').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  const nums = () =>
    page.locator('#pre-rows .pre-num').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(await names()).toEqual(['林志明', '陳美玲', '張建國']);
  expect(await nums()).toEqual(['1', '2', '3']);
  await page.click('#pre-add');
  expect(await nums()).toEqual(['1', '2', '3', '4']);
  await page.locator('#pre-rows [data-del="1"]').click();
  await page.click('#pre-add');
  expect((await nums()).at(-1)).toBe('2'); // 補上被刪掉的那個號次

  await page.locator('#pre-rows .pre-row').nth(1).locator('.cbadge').dragTo(page.locator('#pre-rows .pre-row').first());
  expect((await names()).slice(0, 3)).toEqual(['張建國', '林志明', '']);
  expect(await nums()).toEqual(['1', '2', '3', '4']);
  await page.locator('#pre-rows .pre-row').first().locator('.cbadge').focus();
  await page.keyboard.press('ArrowDown');
  expect((await names()).slice(0, 2)).toEqual(['林志明', '張建國']);
});

test('redoing the transcription finds the candidates and the suggested turn points again', async ({ page }) => {
  fakes.diarize = true; // 說話者辨識有兩個人：模擬模式不問講者模型，換人點要使用者選
  await start(page, site.url);
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#transcript .line').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#transcript .turn.suggested')).not.toHaveCount(0);
  await page.click('[data-step="source"]');
  await expect(page.locator('#saved-candidates')).toBeVisible();

  fakes.audioDelay = 1500; // 重做的轉錄慢一點，才看得到進行中的畫面
  await page.click('#redo-source');
  await page.click('#redo-ok');
  // 轉錄進行中：後面的步驟已經作廢，畫面不能還留著舊的結果
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="running"]')).toHaveCount(1);
  await expect(page.locator('#step-banner .bc[data-state="done"]')).toHaveCount(0);
  await expect(page.locator('#redo-source')).toHaveCount(0); // 進行中只有「取消」
  await page.click('[data-step="speakers"]');
  await expect(page.locator('#transcript .line')).toHaveCount(0);
  await expect(page.locator('#transcript .turn.suggested')).toHaveCount(0);
  // 候選人卡片和對照逐字稿欄位還在，但轉錄進行中不能改
  await page.click('[data-step="source"]');
  await expect(page.locator('#saved-candidates')).toBeVisible();
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
  expect(
    await page
      .locator('#cand-rows .pre-name, #cand-rows .pre-num')
      .evaluateAll((els) => els.every((e) => (e as HTMLInputElement).disabled)),
  ).toBe(true);
  await expect(page.locator('#add-candidate, #rediscover, #cand-rows [data-del]')).toHaveCount(0);
  await expect(page.locator('#reference')).toBeVisible();
  await expect(page.locator('#reference')).toBeDisabled();
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="done"]')).toHaveCount(1, {
    timeout: 30000,
  });
  await page.click('[data-step="source"]'); // 轉錄做完會接著去「講者與段落」
  await expect(page.locator('#reference')).toBeEnabled();
  // 轉錄做完：候選人卡片又能改了
  await expect(page.locator('#cand-rows .pre-name').first()).toBeEnabled();
  await expect(page.locator('#add-candidate')).toBeVisible();
  await page.click('[data-step="speakers"]');
  await expect(page.locator('#transcript .line').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#transcript .turn.suggested')).not.toHaveCount(0);
  await page.click('[data-step="source"]');
  await expect(page.locator('#saved-candidates')).toBeVisible();
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
});

test('step 1 of a saved run shows the reference transcript that was given; redoing with another text uses it, and an empty field drops it', async ({
  page,
}) => {
  await start(page, site.url);
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.fill('#reference', '各位觀眾大家好，今天談預算。');
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="done"]')).toHaveCount(1, {
    timeout: 30000,
  });
  const id = page.url().split('/runs/')[1].split('?')[0];
  const get = async () => (await (await fetch(`${site.url}/api/runs/${id}`)).json()).reference;
  await page.goto(`${site.url}/runs/${id}?step=source`);
  await expect(page.locator('#reference')).toHaveValue('各位觀眾大家好，今天談預算。');
  expect(await get()).toBe('各位觀眾大家好，今天談預算。');

  await page.fill('#reference', '');
  await page.click('#redo-source');
  await page.click('#redo-ok');
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="done"]')).toHaveCount(1, {
    timeout: 30000,
  });
  expect(await get()).toBeNull();
  await page.goto(`${site.url}/runs/${id}?step=source`);
  await expect(page.locator('#reference')).toHaveValue('');
});

test('the start button waits for the search; the search can be run again', async ({ page }) => {
  fakes.chatDelay = 800;
  await start(page, site.url);
  await expect(page.locator('#load')).toBeHidden();
  await expect(page.locator('#load-status')).toContainText('正在讀影片的標題和說明');
  await expect(page.locator('#pre-cands')).toBeVisible();
  await expect(page.locator('#load')).toBeVisible();
  await page.click('#find-cands');
  await expect.poll(() => fakes.chat.length).toBe(2);
});

test('an empty or invalid URL is refused on the home page; /new without a URL goes home; "change URL" goes home', async ({
  page,
}) => {
  await page.goto(site.url + '/');
  await page.click('#start');
  await expect(page.locator('#home-error')).toHaveText('請先貼上 YouTube 影片網址');
  await expect(page).toHaveURL(site.url + '/');
  await page.fill('#yt-url', 'https://example.com/watch');
  await page.click('#start');
  await expect(page.locator('#home-error')).toContainText('不是 YouTube');
  await expect(page).toHaveURL(site.url + '/');
  await page.goto(site.url + '/new');
  await expect(page).toHaveURL(site.url + '/');
  await start(page, site.url);
  await page.click('text=換一個網址');
  await expect(page).toHaveURL(site.url + '/');
  expect(fakes.audio.length).toBe(0);
});

test('reload of the new analysis page shows the same URL and creates no run', async ({ page }) => {
  const count = async () => (await (await fetch(site.url + '/api/runs')).json()).runs.length;
  const before = await count();
  await start(page, site.url);
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/new\?url=/);
  await expect(page.locator('#pre-cands')).toBeVisible();
  await expect(page.locator('.vc-url')).toHaveText(URL_OK.replace('https://www.', ''));
  await expect(page.locator('.vc-title')).toHaveText('新港市長候選人政見發表會');
  expect(await count()).toBe(before);
});

test('reload during a transcription shows the progress again, then the transcript', async ({ page }) => {
  fakes.audioDelay = 3000; // 同時 3 段：7 段約 9 秒，重新整理後還在轉錄
  await start(page, longSite.url);
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.click('#load');
  await expect(page).toHaveURL(/\/runs\//);
  await expect(page.locator('#source-status')).toContainText(/語音轉文字中 \d+ \/ 7 段/);
  // 轉錄進行中：縮圖和標題都還在（標題是影片的標題，不是網址）
  await expect(page.locator('.video-card .thumb img')).toBeVisible();
  await expect(page.locator('.vc-title')).toHaveText('新港市長候選人政見發表會');
  await page.reload();
  await expect(page.locator('.video-card .thumb img')).toBeVisible();
  await expect(page.locator('.vc-title')).toHaveText('新港市長候選人政見發表會');
  await expect(page.locator('#source-status')).toContainText(/語音轉文字中 \d+ \/ 7 段/);
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="running"]')).toHaveCount(1);
  await expect(page.locator('#transcript .line').first()).toBeVisible({ timeout: 30000 });
});

test('the cancel button stops a transcription', async ({ page }) => {
  fakes.audioDelay = 1500;
  await start(page, longSite.url);
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.click('#load');
  await expect(page.locator('#source-status')).toContainText('語音轉文字中');
  await page.click('#cancel-transcribe');
  await expect(page.locator('#source-status')).toContainText('轉錄失敗：已取消');
  const sent = fakes.audio.length;
  await sleep(2000);
  expect(fakes.audio.length).toBe(sent);
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="failed"]')).toHaveCount(1);
  await expect(page.locator('#resume')).toBeVisible(); // 可以從這一步繼續
});

test('the sample loads from the home page with its own candidates and speakers', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await page.click('[data-step="speakers"]');
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('[data-point], [data-first], #suggest')).toHaveCount(0); // 範例的講者不能改
  await expect(page.locator('#transcript .turn')).not.toHaveCount(1);
  expect(errors).toEqual([]);
});

test('starting a sample while the candidates are being found does not show the first result later', async ({
  page,
}) => {
  fakes.chatDelay = 1500;
  await start(page, site.url);
  await expect(page.locator('#load-status')).toContainText('正在讀影片的標題和說明');
  await page.click('a.brand');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await sleep(2000); // 第一次的找候選人已經回來了
  expect(fakes.chat.length).toBe(1);
  await expect(page.locator('#pre-cands')).toHaveCount(0);
});
