// 步驟列和每一步的畫面：圓形狀態、換步驟、還沒做的步驟的提示、重做前的確認、失敗的原因、攻擊矩陣的詳細面板
import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, sleep, splitUnits, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
let longSite: Awaited<ReturnType<typeof startSite>>;

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes, { env: { ANALYSIS_BATCH: '200' } });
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

const states = (page: Page) =>
  page.locator('#step-banner .bc').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
async function sample(page: Page) {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await splitUnits(page); // 範例的講者已經有了：先切分單位，再到逐句分類
}
async function analysed(page: Page) {
  await sample(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
}

test('the banner shows a circle for each step and no state words; steps can be chosen and the choice is in the address', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await sample(page);
  expect(await states(page)).toEqual(['done', 'done', 'done', 'open', 'todo']);
  await expect(page.locator('#step-banner')).not.toContainText(/進行中|尚未開始|已完成|失敗/);
  await expect(page.locator('#step-banner .blabel')).toHaveText([
    '影片來源',
    '講者與段落',
    '切分單位',
    '逐句分類',
    '政見摘要',
  ]);
  await page.click('[data-step="source"]');
  await expect(page).toHaveURL(/\?step=source$/);
  await expect(page.locator('#step-source #next-speakers')).toBeVisible();
  await page.click('#next-speakers');
  await expect(page).toHaveURL(/\?step=speakers$/);
  await expect(page.locator('#step-speakers')).toBeVisible();
  await page.reload();
  await expect(page.locator('#step-speakers')).toBeVisible();
  expect(await states(page)).toEqual(['done', 'open', 'done', 'todo', 'todo']);
  expect(errors).toEqual([]);
});

test('the policy summary cannot be shown before the analysis, and says what to do first; the classification page shows only its controls then', async ({
  page,
}) => {
  await sample(page);
  await expect(page.locator('#step-results, #step-gate')).toHaveCount(0); // 還沒有分析：只有逐句分類的控制項，沒有結果也沒有提示
  await page.click('[data-step="summary"]');
  await expect(page.locator('#step-gate')).toContainText('還沒有分析結果');
  await page.click('#gate-go');
  await expect(page.locator('#step-analyze')).toBeVisible();
});

test('the old ?step=results address opens the sentence classification step', async ({ page }) => {
  await sample(page);
  const url = page.url();
  await page.goto(`${url}?step=results`);
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'analysis');
  await expect(page.locator('#step-analyze')).toBeVisible();
});

test('the policy summary is its own step after the analysis; redo asks only when it should', async ({ page }) => {
  await analysed(page);
  // 分析做完，看的是政見摘要這一步（最後一步）；分析結果在第 4 步
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'summary');
  await expect(page.locator('#step-summary-head h1')).toHaveText('政見摘要');
  // 第 4 步：控制項和結果在同一頁，沒有政見摘要
  await page.click('[data-step="analysis"]');
  await expect(page.locator('#redo-analysis')).toBeVisible();
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  await page.click('#results-tabs [data-tab="units"]');
  await expect(page.locator('#sentence-list')).toBeVisible();
  await expect(page.locator('#policy-summary')).toHaveCount(0);
  await page.click('[data-step="summary"]');
  // 後面沒有做完的步驟：重做分析不用問
  await page.click('#start-summary');
  await expect(page.locator('.summary-cand').first()).toBeVisible({ timeout: 30000 });
  // 摘要做完了：重做分析要先問，取消就什麼都不變
  await page.click('[data-step="analysis"]');
  await page.click('#redo-analysis');
  await expect(page.locator('#redo-ask')).toContainText('政見摘要');
  await page.click('#redo-no');
  await expect(page.locator('#redo-ask')).toHaveCount(0);
  expect(await states(page)).toEqual(['done', 'done', 'done', 'open', 'done']); // 摘要做完，現在看的是逐句分類
  // 範例資料沒有影片：影片來源沒有「重新轉錄」（YouTube 的重新轉錄要先問，見 source.spec.ts）
  await page.click('[data-step="source"]');
  await expect(page.locator('#redo-source')).toHaveCount(0);
  // 範例資料的講者不能改：講者與段落沒有「重新建議」（要先問的規則見 test/web/app-steps.test.ts）
  await page.click('[data-step="speakers"]');
  await expect(page.locator('#suggest')).toHaveCount(0);
  // 政見摘要：不用問，直接重做
  fakes.summaryDelay = 500;
  await page.click('[data-step="summary"]');
  await page.click('#redo-summary');
  await expect(page.locator('#redo-ask')).toHaveCount(0);
  await expect(page.locator('#summary-progress')).toBeVisible();
  await expect(page.locator('#summary-progress')).toHaveCount(0, { timeout: 30000 });
  // 確認之後才重做分析，摘要跟著作廢
  await page.click('[data-step="analysis"]');
  await page.click('#redo-analysis');
  await page.click('#redo-ok');
  await expect(page.locator('#progress')).toHaveCount(0, { timeout: 30000 });
  await page.click('[data-step="summary"]'); // 摘要作廢
  await expect(page.locator('.summary-cand')).toHaveCount(0);
});

test('the unit step lists every turn, splits on request, and shows the units read-only; the analysis waits for it', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page.locator('#step-units')).toBeVisible();
  await expect(page.locator('#units-count')).toContainText('還沒切');
  expect(await page.locator('#units-list .u-turn.unsplit').count()).toBeGreaterThan(0);
  // 逐句分類要等切分單位
  await page.click('[data-step="analysis"]');
  await expect(page.locator('#analyze')).toBeDisabled();
  await page.click('#go-units');
  await expect(page.locator('#step-units')).toBeVisible();
  await page.click('#start-units');
  await expect(page.locator('#to-analysis')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#units-list .u-turn.unsplit')).toHaveCount(0);
  expect(await page.locator('#units-list .u-unit').count()).toBeGreaterThan(0);
  await expect(page.locator('#units-list select, #units-list button:not([data-fold]), #units-list input')).toHaveCount(
    0,
  ); // 只能看，不能改（只有收起／展開）
  // 每一輪收起來只有第一個單位；展開一輪、全部展開、全部收起
  const turns = await page.locator('#units-list [data-fold]').count(); // 只有一個短單位的輪次沒有按鈕，本來就只有一行
  expect(turns).toBeGreaterThan(0);
  await expect(page.locator('#units-list .u-turn.folded')).toHaveCount(turns);
  const first = await page
    .locator('#units-list .u-turn')
    .filter({ has: page.locator('[data-fold]', { hasText: /展開 [2-9]/ }) })
    .first()
    .getAttribute('data-turn');
  const multi = page.locator(`#units-list .u-turn[data-turn="${first}"]`); // 按了之後按鈕的字會變，用輪次的編號找
  await expect(multi.locator('.u-unit')).toHaveCount(1);
  const n = Number((await multi.locator('[data-fold]').textContent())!.match(/\d+/)![0]);
  const folded = (await page.locator('#units-list').boundingBox())!.height;
  await multi.locator('[data-fold]').click();
  await expect(multi.locator('.u-unit')).toHaveCount(n);
  await expect(multi.locator('[data-fold]')).toHaveAttribute('aria-expanded', 'true');
  await page.click('#units-toggle-all');
  await expect(page.locator('#units-list .u-turn.folded')).toHaveCount(0);
  expect((await page.locator('#units-list').boundingBox())!.height).toBeGreaterThan(folded);
  await page.click('#units-toggle-all');
  await expect(page.locator('#units-list .u-turn.folded')).toHaveCount(turns);
  // 鍵盤也可以展開
  await multi.locator('[data-fold]').focus();
  await page.keyboard.press('Enter');
  await expect(multi.locator('.u-unit')).toHaveCount(n);
  await expect(page.locator('#redo-units-all')).toHaveText('全部重新切分'); // 重做在卡片裡
  await page.click('#to-analysis');
  await expect(page.locator('#analyze')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('a failed step keeps its reason visible in its own view after a reload, and the banner marks it', async ({
  page,
}) => {
  fakes.audioDelay = 1500;
  await page.goto(longSite.url + '/');
  await page.fill('#yt-url', 'https://www.youtube.com/watch?v=abcdefghijk');
  await page.click('#start');
  await expect(page.locator('#pre-cands')).toBeVisible();
  await page.click('#load');
  await expect(page.locator('#source-status')).toContainText('語音轉文字中');
  await page.click('#cancel-transcribe');
  await expect(page.locator('#source-status')).toContainText('轉錄失敗：已取消');
  await sleep(300);
  await page.reload();
  await expect(page.locator('#source-status')).toContainText('轉錄失敗：已取消');
  await expect(page.locator('#step-banner [data-step="source"] .bc[data-state="failed"]')).toHaveCount(1);
  await expect(page.locator('#resume')).toBeVisible();
});

test('a time in the attack panel opens the speaker segmentation step at that sentence and seeks the video; paging does not', async ({
  page,
}) => {
  // 有影片的一筆：範例資料的逐字稿和講者（只有範例可以直接寫入講者），加上影片編號，結果裡才有播放器
  const post = (m: string, u: string, b: unknown) =>
    fetch(site.url + u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(
      (r) => r.json(),
    );
  const sampleJson = await (await fetch(site.url + '/sample.json')).json();
  const candidates = sampleJson.candidates.map((c: { name: string; number?: number }, i: number) => ({
    id: `c${i + 1}`,
    number: c.number ?? null,
    name: c.name,
  }));
  const id = (
    await post('POST', '/api/runs', { source: { kind: 'sample', videoId: 'abcdefghijk', title: '有影片的一筆' } })
  ).run.id;
  await post('PUT', `/api/runs/${id}/transcript`, {
    title: '有影片的一筆',
    videoId: 'abcdefghijk',
    cues: sampleJson.cues,
  });
  await post('PUT', `/api/runs/${id}/speakers`, { candidates, speakers: sampleJson.speakers });
  await page.goto(`${site.url}/runs/${id}?step=units`);
  await page.click('#start-units');
  await expect(page.locator('#to-analysis')).toBeVisible({ timeout: 30000 }); // 每一輪都切好了
  await page.click('#to-analysis');
  await page.click('#analyze');
  await expect(page.locator('#attack-details')).toBeVisible({ timeout: 30000 }); // 結果在逐句分類這一頁，不用換頁
  await expect(page.locator('#attack-details')).toBeVisible();
  expect(await page.locator('[data-cell]').count()).toBeGreaterThan(0);
  const n = Number((await page.locator('#atk-index').textContent())!.split('/')[1]);
  if (n > 1) {
    await page.click('#atk-next');
    await page.click('#atk-prev');
  }
  await expect(page).not.toHaveURL(/step=speakers/); // 換上一組／下一組不離開分析結果
  // 時間：換到講者與段落，影片跳到那一句
  await page.locator('#attack-details .ap-line .ts').first().click();
  await expect(page).toHaveURL(/step=speakers$/);
  await expect(page.locator('.fake-player').first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __yt: { seeks: number[] } }).__yt.seeks.length))
    .toBe(1);
  await expect(page.locator('#transcript .line.current')).toHaveCount(1);
});
