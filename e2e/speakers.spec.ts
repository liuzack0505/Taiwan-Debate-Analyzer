// 講者標記：放、改、移動、取消換人點；略過；重新整理後還在；有分析時先確認
import { expect, test, type Page } from '@playwright/test';
import { Fakes, sleep, startSite, stubYouTube, unitsThenAnalysis } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
const post = (m: string, u: string, b?: unknown) =>
  fetch(site.url + u, {
    method: m,
    headers: { 'content-type': 'application/json' },
    body: b === undefined ? undefined : JSON.stringify(b),
  }).then((r) => r.json());

// 新的一筆：轉錄好、講者這一步做完（沿用確認過的三位候選人，一開始全部是主持人）
async function newRun({ withDescription = false } = {}) {
  const id = (
    await post('POST', '/api/transcript', {
      url: 'https://www.youtube.com/watch?v=abcdefghijk',
      candidates: [
        { name: '林志明', number: 1 },
        { name: '陳美玲', number: 2 },
        { name: '張建國', number: 3 },
      ],
      moderator: '王大明',
    })
  ).runId;
  for (let i = 0; i < 200 && (await post('GET', `/api/runs/${id}`)).run.stages.transcript.status === 'running'; i++)
    await sleep(100);
  const g = await post('GET', `/api/runs/${id}`);
  // 帶影片編號時會讀影片說明（講者模型的參考；模擬模式不問模型）
  await post('POST', '/api/speakers', {
    runId: id,
    ...(withDescription ? { videoId: 'abcdefghijk' } : {}),
    cues: g.transcript.cues,
  });
  return id;
}

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  fakes.text = Array.from({ length: 30 }, (_, i) => `这是第${i}句话的内容。`).join('');
  site = await startSite(fakes);
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

const line = (page: Page, i: number) => page.locator(`#transcript .line[data-i="${i}"]`);
async function mark(page: Page, i: number, speaker: string) {
  await line(page, i).locator('.txt').click();
  await expect(page.locator('#turn-menu')).toBeVisible();
  await page.click(`#turn-menu [data-speaker="${speaker}"]`);
  await expect(page.locator('#turn-menu')).toHaveCount(0);
}
const heads = (page: Page) =>
  page
    .locator('#transcript .turn')
    .evaluateAll((els) =>
      els.map((e) => `${e.id.replace('turn-', '')}:${e.querySelector('.turn-head .b')?.textContent}`),
    );
const saved = async (page: Page) => expect(page.locator('#save-status')).toHaveText('已儲存');

test('place, change, move and remove turn points; skipped lines are dimmed; a reload shows the saved marks', async ({
  page,
}) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(30);
  expect(await heads(page)).toEqual(['0:主持']);

  await mark(page, 5, 'c1');
  await mark(page, 10, 'skip');
  await mark(page, 15, 'c2');
  await saved(page);
  expect(await heads(page)).toEqual(['0:主持', '5:1', '10:提問', '15:2']);
  await expect(page.locator('#turn-10')).toHaveClass(/trimmed/);

  // 在已經是換人點的那一句再選：改那一段的講者
  await mark(page, 5, 'c3');
  expect(await heads(page)).toEqual(['0:主持', '5:3', '10:提問', '15:2']);

  // 拖標題移動換人點：只能在前後兩個換人點之間
  // 逐字稿的框會捲動：先把要拖的那一段捲到框的最上面，目標那一句就在同一個畫面裡，拖的時候不會再捲
  const top = (n: number) => page.locator(`#turn-${n}`).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await top(5);
  await page.locator('#turn-5 .turn-head').dragTo(line(page, 7));
  expect(await heads(page)).toEqual(['0:主持', '7:3', '10:提問', '15:2']);
  await top(7);
  await page.locator('#turn-7 .turn-head').dragTo(line(page, 12)); // 超過下一個換人點：不動
  expect(await heads(page)).toEqual(['0:主持', '7:3', '10:提問', '15:2']);

  // 點標題取消換人點：這一段併入前一段
  await page.click('#turn-15 .turn-head');
  expect(await heads(page)).toEqual(['0:主持', '7:3', '10:提問']);
  await saved(page);

  // 第一段的標題：選一開始的發言者
  await page.click('#turn-0 .turn-head[data-first]');
  await page.click('#turn-menu [data-speaker="other"]');
  expect(await heads(page)).toEqual(['0:提問', '7:3', '10:提問']);
  await saved(page);

  await page.reload();
  await expect(page.locator('#transcript .line')).toHaveCount(30);
  expect(await heads(page)).toEqual(['0:提問', '7:3', '10:提問']);
  await expect(page.locator('#turn-10')).toHaveClass(/trimmed/);
  const sp = (await post('GET', `/api/runs/${id}`)).speakers;
  expect(sp.marks).toEqual([
    { cue: 0, speaker: 'other' },
    { cue: 7, speaker: 'c3' },
    { cue: 10, speaker: 'skip' },
  ]);
});

test('after step 1 the candidates cannot be changed: the chips are plain text and there is no search again button', async ({
  page,
}) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#cand-chips .chip')).toHaveCount(3);
  await expect(page.locator('#cand-chips button, #cand-form, #rediscover')).toHaveCount(0);
  await page.locator('#cand-chips .chip').first().click();
  await expect(page.locator('#cand-form')).toHaveCount(0);
});

test('changing the speakers of a run with an analysis asks first; cancel keeps everything', async ({ page }) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await mark(page, 5, 'c1');
  await saved(page);
  await unitsThenAnalysis(page);
  await page.click('#analyze');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3, { timeout: 20000 }); // 結果出現在逐句分類這一頁
  await page.click('[data-step="speakers"]');
  await mark(page, 10, 'c2');
  await expect(page.locator('#edit-confirm')).toBeVisible();
  await page.click('#edit-no');
  await expect(page.locator('#edit-confirm')).toHaveCount(0);
  expect(await heads(page)).toEqual(['0:主持', '5:1']);
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1);
  await mark(page, 10, 'c2');
  await page.click('#edit-ok');
  expect(await heads(page)).toEqual(['0:主持', '5:1', '10:2']);
  await expect(page.locator('[data-step="analysis"] .bc[data-state="todo"]')).toHaveCount(1);
  await saved(page);
  expect((await post('GET', `/api/runs/${id}`)).run.stages.analysis.status).toBe('pending');
});

test('the speaker step shows the cost of 重新建議; the description schedule makes no suggestion; suggestions from voices can be removed like any turn point', async ({
  page,
}) => {
  const id = await newRun({ withDescription: true }); // 說明裡有「0:02 林志明」的時間表
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#speakers-info')).toContainText('重新建議粗估約');
  await expect(page.locator('#transcript .turn.suggested')).toHaveCount(0); // 時間表不再產生建議
  await page.click('#suggest');
  await expect(page.locator('#save-status')).toHaveText('這份逐字稿沒有說話者辨識的結果，所以沒有建議');
  // 說話者辨識建議的換人點（模擬模式不問講者模型）：和其他換人點一樣可以拿掉
  const g = await post('GET', `/api/runs/${id}`);
  await post('PUT', `/api/runs/${id}/speakers`, {
    candidates: g.speakers.candidates,
    marks: [
      { cue: 5, speaker: 'c1', suggested: true },
      { cue: 12, speaker: 'c2', suggested: true },
    ],
  });
  await page.reload();
  const suggested = page.locator('#transcript .turn.suggested');
  await expect(suggested).toHaveCount(2);
  await suggested.first().locator('.turn-head').click();
  await expect(suggested).toHaveCount(1);
  await saved(page);
});

test('step 1 of a saved run: rename, renumber, add, delete, drag and find again are saved', async ({ page }) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=source`);
  await expect(page.locator('#saved-candidates')).toBeVisible();
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
  await expect(page.locator('#cand-rows .pre-name').first()).toHaveValue('林志明');
  await expect(page.locator('#saved-candidates .pre-mod')).toHaveCount(0);
  await expect(page.locator('#rediscover')).toBeVisible();
  const list = async () =>
    (await post('GET', `/api/runs/${id}`)).speakers.candidates.map(
      (c: { name: string; number: number | null }) => `${c.name}:${c.number}`,
    );

  await page.locator('#cand-rows [data-cand="c1"] .pre-name').fill('林志明二世');
  await page.locator('#cand-rows [data-cand="c1"] .pre-name').press('Enter');
  await expect(page.locator('#cand-save-status')).toHaveText('已儲存');
  await page.locator('#cand-rows [data-cand="c2"] .pre-num').fill('7');
  await page.locator('#cand-rows [data-cand="c2"] .pre-num').press('Enter');
  await expect.poll(list).toEqual(['林志明二世:1', '陳美玲:7', '張建國:3']);

  // 姓名清空：還原，不存
  await page.locator('#cand-rows [data-cand="c3"] .pre-name').fill('');
  await page.locator('#cand-rows [data-cand="c3"] .pre-name').press('Enter');
  await expect(page.locator('#cand-rows [data-cand="c3"] .pre-name')).toHaveValue('張建國');

  // 加入（拿還沒有人用的最小號次）、刪除
  await page.click('#add-candidate');
  await page.locator('#draft-row .pre-name').fill('新的人');
  await page.locator('#draft-row .pre-name').press('Enter');
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(4);
  await page.click('#cand-rows [data-del="c2"]');
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
  await expect.poll(list).toEqual(['林志明二世:1', '張建國:3', '新的人:2']);

  // 拖曳：順序換了，號次跟著順序走
  await page.locator('#cand-rows [data-cand="c4"] .cbadge').dragTo(page.locator('#cand-rows [data-cand="c1"]'));
  await expect.poll(list).toEqual(['新的人:1', '林志明二世:2', '張建國:3']);

  // 講者與段落看到同一份名單，但那裡只能看
  await page.click('[data-step="speakers"]');
  await expect(page.locator('#cand-chips')).toContainText('新的人');
  await expect(page.locator('#cand-chips')).not.toContainText('陳美玲');
  await expect(page.locator('#cand-chips button, #cand-form, #rediscover')).toHaveCount(0);
});

test('step 1 of a saved run: find again keeps the candidates and says that nothing is new', async ({ page }) => {
  const id = await newRun({ withDescription: true });
  await page.goto(`${site.url}/runs/${id}?step=source`);
  await page.click('#rediscover');
  await expect(page.locator('#cand-save-status')).toHaveText('沒有找到新的候選人，也沒有新的建議');
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
});

test("step 1 of a saved run: the sample's candidates cannot be edited", async ({ page }) => {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await page.click('[data-step="source"]');
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
  await expect(page.locator('#cand-rows .pre-name').first()).toBeDisabled();
  await expect(page.locator('#add-candidate, #rediscover, #cand-rows [data-del]')).toHaveCount(0);
});

test('sections: every turn starts unclassified, the user classifies turns, kinds are saved with the speakers, a row click focuses its sentence; the next analysis reads them', async ({
  page,
}) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await mark(page, 5, 'c1');
  await mark(page, 10, 'c2');
  await mark(page, 15, 'c1');
  await saved(page);
  // 一輪一行，程式不猜：都還沒分類
  await expect(page.locator('#sections .sb-list li')).toHaveCount(4);
  await expect(page.locator('#sections-count')).toContainText('已分類 0 / 4');
  for (const sel of await page.locator('[data-turn-kind]').all()) await expect(sel).toHaveValue('');
  await page.locator('[data-turn-kind="5"]').selectOption('cross');
  await saved(page);
  await page.locator('[data-turn-kind="10"]').selectOption('cross');
  await saved(page);
  await page.reload();
  await expect(page.locator('[data-turn-kind="10"]')).toHaveValue('cross');
  await expect(page.locator('[data-turn-kind="0"]')).toHaveValue('');
  expect((await post('GET', `/api/runs/${id}`)).speakers.sections).toEqual([{ from: 5, to: 14, kind: 'cross' }]);
  // 沒有「從這句分開」；點一行：頁面捲到逐字稿那一句，那一句有焦點
  await expect(page.locator('[data-turn-split]')).toHaveCount(0);
  await page.locator('#sections [data-turn="15"] .sb-text').click();
  await expect(page.locator('.line[data-i="15"]')).toBeFocused();
  await expect(page.locator('.line[data-i="15"]')).toHaveClass(/focused/);
  await expect(page.locator('.line[data-i="15"]')).toBeInViewport();
  await unitsThenAnalysis(page);
  await page.click('#analyze');
  await expect
    .poll(async () => (await post('GET', `/api/runs/${id}`)).run.stages.analysis.status, { timeout: 30000 })
    .toBe('done');
  await expect(page.locator('#points-count')).toBeVisible(); // 討論點出現在結果裡
  await expect(page.locator('#exchanges')).toHaveCount(0); // 沒有交鋒表
  const g = await post('GET', `/api/runs/${id}`);
  expect(Array.isArray(g.analysis.groups) && g.analysis.groups.length > 0).toBe(true);
  expect(Array.isArray(g.analysis.links)).toBe(true);
});

test('a kind change after the analysis asks nothing and keeps the analysis and the reply results; 只重做交鋒分析 still runs and keeps the labels', async ({
  page,
}) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await mark(page, 5, 'c1');
  await mark(page, 10, 'c2');
  await mark(page, 15, 'c1');
  await saved(page);
  await page.locator('[data-turn-kind="5"]').selectOption('cross');
  await saved(page);
  await unitsThenAnalysis(page);
  await page.click('#analyze');
  await expect
    .poll(async () => (await post('GET', `/api/runs/${id}`)).run.stages.analysis.status, { timeout: 30000 })
    .toBe('done');
  await expect(page.locator('#comp .comp-name')).toHaveCount(3);
  const { labels, links } = (await post('GET', `/api/runs/${id}`)).analysis;
  await expect(page.locator('#redo-exchanges')).toBeVisible();
  await expect(page.locator('#redo-exchanges-info')).toHaveCount(0); // 模擬模式沒有交鋒模型：只重做交鋒不送請求，沒有粗估
  await expect(page.locator('#replies-stale')).toHaveCount(0);

  // 改一輪的種類：不用確認，分析還是做完的
  await page.click('[data-step="speakers"]');
  await page.locator('[data-turn-kind="10"]').selectOption('cross');
  await expect(page.locator('#edit-confirm')).toHaveCount(0);
  await saved(page);
  const g = await post('GET', `/api/runs/${id}`);
  expect(g.run.stages.analysis.status).toBe('done');
  expect(g.run.stages.units.status).toBe('done');
  expect(g.analysis.labels).toEqual(labels);

  expect(g.analysis.links).toEqual(links); // 交鋒不看段落：回應的結果不動，也沒有過時的說明
  await page.click('[data-step="analysis"]');
  await expect(page.locator('#replies-stale, #results-replies-stale')).toHaveCount(0);
  const before = await page.locator('#comp .comp-meta').allTextContents();
  // 等重做的請求回來（狀態在重做開始前也是 done，重做會先清掉舊的連線），再等它做完
  const started = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith(`/api/runs/${id}/analysis`),
  );
  await page.click('#redo-exchanges');
  await started;
  await expect
    .poll(async () => (await post('GET', `/api/runs/${id}`)).run.stages.analysis.status, { timeout: 30000 })
    .toBe('done');
  await expect(page.locator('#progress')).toHaveCount(0, { timeout: 30000 });
  await expect.poll(() => page.locator('#comp .comp-meta').allTextContents(), { timeout: 30000 }).toEqual(before); // 分類沒有變，統計也一樣
  const after = await post('GET', `/api/runs/${id}`);
  expect(after.analysis.labels).toEqual(labels);
  expect(after.analysis.links).toEqual(links); // 模擬的連線只看輪次和分類：重做還是一樣
  expect('sections' in after.analysis).toBe(false);
});

test('a turn point that needs a speaker is tagged; the next step waits until the user chooses one', async ({
  page,
}) => {
  const id = await newRun();
  const g = await post('GET', `/api/runs/${id}`);
  // 說話者辨識建議的換人點，但不知道是誰
  await post('PUT', `/api/runs/${id}/speakers`, {
    candidates: g.speakers.candidates,
    marks: [
      { cue: 5, speaker: 'c1' },
      { cue: 12, speaker: 'other', suggested: true, unknown: true },
    ],
  });
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#turn-12 [data-unknown="12"]')).toHaveText('選擇講者');
  await expect(page.locator('#turn-12 .turn-head strong')).toHaveText('未知講者');
  await expect(page.locator('#unknown-marks')).toContainText('1 個換人點');
  await expect(page.locator('#to-units')).toBeDisabled();
  await page.click('[data-unknown="12"]');
  await expect(page.locator('#turn-menu')).toBeVisible();
  await page.click('#turn-menu [data-speaker="c2"]');
  await saved(page);
  await expect(page.locator('[data-unknown]')).toHaveCount(0);
  await expect(page.locator('#to-units')).toBeEnabled();
  expect((await post('GET', `/api/runs/${id}`)).speakers.marks).toEqual([
    { cue: 5, speaker: 'c1' },
    { cue: 12, speaker: 'c2' },
  ]);
  await page.click('#to-units');
  await expect(page.locator('#step-units')).toBeVisible();
});

test('two candidates in a row are listed as a reminder with a tag on the turn; look jumps there, no problem hides it, a cross-examination kind makes it normal', async ({
  page,
}) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(30);
  await expect(page.locator('#turn-checks')).toHaveCount(0); // 沒有換人點：沒有提醒
  await mark(page, 5, 'c1');
  await mark(page, 10, 'c2'); // 主持人 → 1 → 2：兩位候選人直接接著講
  await mark(page, 15, 'mod');
  await mark(page, 20, 'c1');
  await mark(page, 25, 'c1');
  await saved(page);
  await expect(page.locator('#turn-checks li')).toHaveCount(1);
  await expect(page.locator('#turn-checks li')).toHaveAttribute('data-at', '10');
  await expect(page.locator('#turn-checks')).toContainText('1 處發言順序可能有誤');
  await expect(page.locator('#turn-checks li')).toContainText('（沒分類）');
  await expect(page.locator('.check-tag')).toHaveCount(1);
  await expect(page.locator('#turn-10 .check-tag')).toBeVisible();
  // 提醒不擋下一步
  await expect(page.locator('#to-units')).toBeEnabled();

  // 「看這裡」：捲到逐字稿那一輪
  await page.locator('[data-look="10"]').click();
  await expect(page.locator('.line[data-i="10"]')).toHaveClass(/focused/);

  // 把那一輪分類成交叉詰問：兩位候選人直接接著講就是正常的
  await page.locator('[data-turn-kind="10"]').selectOption('cross');
  await saved(page);
  await expect(page.locator('#turn-checks')).toHaveCount(0);
  await expect(page.locator('.check-tag')).toHaveCount(0);

  // 改回沒分類：又出現；「沒問題」收起來，重新整理後會再出現
  await page.locator('[data-turn-kind="10"]').selectOption('');
  await saved(page);
  await expect(page.locator('#turn-checks li')).toHaveCount(1);
  await page.locator('[data-dismiss="10"]').click();
  await expect(page.locator('#turn-checks')).toHaveCount(0);
  await expect(page.locator('.check-tag')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#turn-checks li')).toHaveCount(1);
});
