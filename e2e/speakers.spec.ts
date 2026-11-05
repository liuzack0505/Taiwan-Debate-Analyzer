// 講者標記：放、改、移動、取消換人點；略過；重新整理後還在；有分析時先確認
import { expect, test, type Page } from '@playwright/test';
import { Fakes, sleep, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
const post = (m: string, u: string, b?: unknown) => fetch(site.url + u, { method: m, headers: { 'content-type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) }).then((r) => r.json());

// 新的一筆：轉錄好、講者這一步做完（沿用確認過的三位候選人，一開始全部是主持人）
async function newRun({ withDescription = false } = {}) {
  const id = (await post('POST', '/api/transcript', { url: 'https://www.youtube.com/watch?v=abcdefghijk', candidates: [{ name: '林志明', number: 1 }, { name: '陳美玲', number: 2 }, { name: '張建國', number: 3 }], moderator: '王大明' })).runId;
  for (let i = 0; i < 200 && (await post('GET', `/api/runs/${id}`)).run.stages.transcript.status === 'running'; i++) await sleep(100);
  const g = await post('GET', `/api/runs/${id}`);
  // 帶影片編號時會讀影片說明的時間表，產生建議的換人點
  await post('POST', '/api/speakers', { runId: id, ...(withDescription ? { videoId: 'abcdefghijk' } : {}), cues: g.transcript.cues });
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
const heads = (page: Page) => page.locator('#transcript .turn').evaluateAll((els) => els.map((e) => `${e.id.replace('turn-', '')}:${e.querySelector('.turn-head .b')?.textContent}`));
const saved = async (page: Page) => expect(page.locator('#save-status')).toHaveText('已儲存');

test('place, change, move and remove turn points; skipped lines are dimmed; a reload shows the saved marks', async ({ page }) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(30);
  expect(await heads(page)).toEqual(['0:主持']);

  await mark(page, 5, 'c1');
  await mark(page, 10, 'skip');
  await mark(page, 15, 'c2');
  await saved(page);
  expect(await heads(page)).toEqual(['0:主持', '5:1', '10:其他', '15:2']);
  await expect(page.locator('#turn-10')).toHaveClass(/trimmed/);

  // 在已經是換人點的那一句再選：改那一段的講者
  await mark(page, 5, 'c3');
  expect(await heads(page)).toEqual(['0:主持', '5:3', '10:其他', '15:2']);

  // 拖標題移動換人點：只能在前後兩個換人點之間
  // 逐字稿的框會捲動：先把要拖的那一段捲到框的最上面，目標那一句就在同一個畫面裡，拖的時候不會再捲
  const top = (n: number) => page.locator(`#turn-${n}`).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await top(5);
  await page.locator('#turn-5 .turn-head').dragTo(line(page, 7));
  expect(await heads(page)).toEqual(['0:主持', '7:3', '10:其他', '15:2']);
  await top(7);
  await page.locator('#turn-7 .turn-head').dragTo(line(page, 12)); // 超過下一個換人點：不動
  expect(await heads(page)).toEqual(['0:主持', '7:3', '10:其他', '15:2']);

  // 點標題取消換人點：這一段併入前一段
  await page.click('#turn-15 .turn-head');
  expect(await heads(page)).toEqual(['0:主持', '7:3', '10:其他']);
  await saved(page);

  // 第一段的標題：選一開始的發言者
  await page.click('#turn-0 .turn-head[data-first]');
  await page.click('#turn-menu [data-speaker="other"]');
  expect(await heads(page)).toEqual(['0:其他', '7:3', '10:其他']);
  await saved(page);

  await page.reload();
  await expect(page.locator('#transcript .line')).toHaveCount(30);
  expect(await heads(page)).toEqual(['0:其他', '7:3', '10:其他']);
  await expect(page.locator('#turn-10')).toHaveClass(/trimmed/);
  const sp = (await post('GET', `/api/runs/${id}`)).speakers;
  expect(sp.marks).toEqual([{ cue: 0, speaker: 'other' }, { cue: 7, speaker: 'c3' }, { cue: 10, speaker: 'skip' }]);
});

test('after step 1 the candidates cannot be changed: the chips are plain text and there is no search again button', async ({ page }) => {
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
  await page.click('[data-step="analysis"]');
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

test('suggestions from the video description can be produced; they stay in the transcript and the user removes or moves them', async ({ page }) => {
  const id = await newRun({ withDescription: true });
  await page.goto(`${site.url}/runs/${id}?step=speakers`);
  await page.click('#suggest');
  await expect(page.locator('#save-status')).toContainText(/已加入 \d+ 個建議/);
  await expect(page.locator('#sug-bar')).toHaveCount(0); // 沒有另外一個換人點的面板
  const suggested = page.locator('#transcript .turn.suggested');
  await expect(suggested).not.toHaveCount(0);
  const n = await suggested.count();
  // 點標題取消一個建議的換人點：和其他換人點一樣
  await suggested.first().locator('.turn-head').click();
  await expect(suggested).toHaveCount(n - 1);
  await saved(page);
});

test('step 1 of a saved run: rename, renumber, add, delete, drag and find again are saved', async ({ page }) => {
  const id = await newRun();
  await page.goto(`${site.url}/runs/${id}?step=source`);
  await expect(page.locator('#saved-candidates')).toBeVisible();
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
  await expect(page.locator('#cand-rows .pre-name').first()).toHaveValue('林志明');
  await expect(page.locator('#cand-rows .pre-mod')).toContainText('王大明');
  await expect(page.locator('#rediscover')).toBeVisible();
  const list = async () => (await post('GET', `/api/runs/${id}`)).speakers.candidates.map((c: { name: string; number: number | null }) => `${c.name}:${c.number}`);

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

  // 發言者分段看到同一份名單，但那裡只能看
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

test('step 1 of a saved run: the sample\'s candidates cannot be edited', async ({ page }) => {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  await page.click('[data-step="source"]');
  await expect(page.locator('#cand-rows .pre-row[data-cand]')).toHaveCount(3);
  await expect(page.locator('#cand-rows .pre-name').first()).toBeDisabled();
  await expect(page.locator('#add-candidate, #rediscover, #cand-rows [data-del]')).toHaveCount(0);
});

test('sections: every turn starts unclassified, the user classifies and splits turns, kinds and splits are saved with the speakers; the next analysis reads them', async ({ page }) => {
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
  // 一輪發言從中間分開：沒分類也存著，重新載入還在，可以併回
  await page.locator('[data-turn-split="15"]').selectOption('20');
  await saved(page);
  await page.reload();
  await expect(page.locator('#sections .sb-list li')).toHaveCount(5);
  await expect(page.locator('[data-turn-kind="20"]')).toHaveValue('');
  expect((await post('GET', `/api/runs/${id}`)).speakers.breaks).toEqual([20]);
  await page.click('[data-turn-merge="20"]');
  await saved(page);
  await expect(page.locator('#sections .sb-list li')).toHaveCount(4);
  await page.locator('[data-turn-split="15"]').selectOption('20');
  await saved(page);
  await page.click('[data-step="analysis"]');
  await page.click('#analyze');
  await expect.poll(async () => (await post('GET', `/api/runs/${id}`)).run.stages.analysis.status, { timeout: 30000 }).toBe('done');
  await expect(page.locator('#exchanges')).toBeVisible(); // 交鋒出現在結果裡
  const g = await post('GET', `/api/runs/${id}`);
  expect(g.analysis.units).toBe(4);
  expect(Array.isArray(g.analysis.replies)).toBe(true);
});
