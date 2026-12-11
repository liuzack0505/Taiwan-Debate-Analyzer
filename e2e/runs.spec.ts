// 首頁的卡片；每一筆分析有自己的網址 /runs/<id>，步驟在 ?step=
import { expect, test } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
const ids: string[] = [];

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes);
  // 兩筆範例資料
  const sample = await (await fetch(site.url + '/sample.json')).json();
  const candidates = sample.candidates.map((c: { name: string; number?: number }, i: number) => ({
    id: `c${i + 1}`,
    number: c.number ?? null,
    name: c.name,
  }));
  for (const title of ['第一場', '第二場']) {
    const post = (m: string, u: string, b: unknown) =>
      fetch(site.url + u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(
        (r) => r.json(),
      );
    const id = (await post('POST', '/api/runs', { source: { kind: 'sample', title } })).run.id;
    await post('PUT', `/api/runs/${id}/transcript`, { title, cues: sample.cues });
    await post('PUT', `/api/runs/${id}/speakers`, { candidates, speakers: sample.speakers });
    ids.push(id);
  }
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

test('home lists a tile for each run, newest first; a tile opens the run at its address, and the back button returns', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await expect(page.locator('.tile')).toHaveCount(2);
  expect(await page.locator('.tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-run')))).toEqual([
    ids[1],
    ids[0],
  ]); // 新的在前
  await expect(page.locator('#step-banner')).toHaveCount(0); // 首頁不顯示任何一筆
  await page.click(`[data-run="${ids[0]}"]`);
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}`);
  await expect(page.locator('#step-banner')).toBeVisible();
  await page.click('[data-step="speakers"]');
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('.step-head .crumb')).toContainText('第一場');
  await page.goBack();
  await expect(page).toHaveURL(`${site.url}/runs/${ids[0]}`);
  await page.goBack();
  await expect(page).toHaveURL(`${site.url}/`);
  await expect(page.locator('#step-banner')).toHaveCount(0);
  await page.click(`[data-run="${ids[1]}"]`);
  await page.click('[data-step="speakers"]');
  await expect(page.locator('.step-head .crumb')).toContainText('第二場');
  expect(errors).toEqual([]);
});

test('loading the address directly opens the run, and a reload keeps the step', async ({ page }) => {
  await page.goto(`${site.url}/runs/${ids[1]}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('.step-head .crumb')).toContainText('第二場');
  await page.reload();
  await expect(page).toHaveURL(`${site.url}/runs/${ids[1]}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(122);
  await expect(page.locator('.step-head .crumb')).toContainText('第二場');
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'speakers');
});

test('without ?step= the first step that is not done is shown (the unit step for a run with speakers)', async ({
  page,
}) => {
  await page.goto(`${site.url}/runs/${ids[0]}`);
  await expect(page.locator('#step-units')).toBeVisible();
  await expect(page.locator('#step-banner [aria-current="step"]')).toHaveAttribute('data-step', 'units');
  await page.goto(`${site.url}/runs/${ids[0]}?step=nope`); // 不認得的步驟：同樣看第一個沒做完的
  await expect(page.locator('#step-units')).toBeVisible();
});

test('an unknown or malformed id says the run was not found and links to the home page', async ({ page }) => {
  await page.goto(`${site.url}/runs/00000000-0000-4000-8000-000000000000`);
  await expect(page.locator('#open-error')).toContainText('找不到這筆分析');
  await expect(page.locator('#step-banner')).toHaveCount(0);
  await page.click('#open-error a[href="/"]');
  await expect(page).toHaveURL(`${site.url}/`);
  await expect(page.locator(`[data-run="${ids[0]}"]`)).toBeVisible();
  await page.goto(`${site.url}/runs/not-a-uuid`);
  await expect(page.locator('#open-error')).toContainText('格式不對');
});

test('a run is deleted from its tile after a confirmation in the tile; cancel keeps it; a reload shows it is gone', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  const made: string[] = [];
  for (const title of ['刪除測試一', '刪除測試二']) {
    const r = await fetch(site.url + '/api/runs', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: { kind: 'sample', title } }),
    });
    made.push((await r.json()).run.id);
  }
  await page.goto(site.url + '/');
  const tiles = page.locator('.tile');
  const [gone, kept] = made;
  await expect(page.locator(`[data-run="${gone}"]`)).toBeVisible();
  const n = await tiles.count();
  // 刪除按鈕在卡片上（滑鼠移過去才出現），按了不會打開
  await page.hover(`[data-run="${gone}"]`);
  await page.click(`[data-delete-run="${gone}"]`);
  await expect(page).toHaveURL(`${site.url}/`);
  await expect(page.locator(`#delete-ask-${gone}`)).toContainText('刪除「刪除測試一」？刪除後不能復原。');
  // 取消：卡片還在
  await page.click(`#delete-ask-${gone} [data-delete-no]`);
  await expect(page.locator(`#delete-ask-${gone}`)).toHaveCount(0);
  await expect(tiles).toHaveCount(n);
  // 刪除：卡片不見，其他的還在，網址不變
  await page.hover(`[data-run="${gone}"]`);
  await page.click(`[data-delete-run="${gone}"]`);
  await page.click(`#delete-ask-${gone} [data-delete-ok]`);
  await expect(page.locator(`[data-run="${gone}"]`)).toHaveCount(0);
  await expect(tiles).toHaveCount(n - 1);
  await expect(page.locator(`[data-run="${kept}"]`)).toBeVisible();
  await expect(page).toHaveURL(`${site.url}/`);
  await page.reload();
  await expect(page.locator(`[data-run="${kept}"]`)).toBeVisible();
  await expect(page.locator(`[data-run="${gone}"]`)).toHaveCount(0);
  await page.goto(`${site.url}/runs/${gone}`);
  await expect(page.locator('#open-error')).toContainText('找不到這筆分析');
  expect(errors.filter((e) => !/404/.test(e))).toEqual([]);
});

// 放在最後：它把分析移到分區，前面的測試都假設首頁看得到兩張卡片
test('collections: add one, drag a tile onto it, reorder by dragging, and the run page links back to it', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await expect(page.locator('#runs-title')).toHaveText('未歸類');
  await expect(page.locator('.tile').first()).toBeVisible();
  const n = await page.locator('.tile').count();
  for (const name of ['2026地方選舉', '2026公投']) {
    await page.click('#collection-add');
    await page.fill('#collection-new', name);
    await page.press('#collection-new', 'Enter');
    await expect(page.locator('#runs-title')).toHaveText(name); // 新的分區打開了
  }
  await expect(page.locator('#collections .coll-name')).toHaveText(['2026地方選舉', '2026公投', '未歸類']);
  await page.click('[data-collection="unsorted"] .coll-pick');
  await expect(page).toHaveURL(`${site.url}/?collection=unsorted`);
  const run = await page.locator('.tile-wrap').first().getAttribute('data-tile');
  await page.locator(`[data-tile="${run}"]`).dragTo(page.locator('#collections .coll').nth(1)); // 「2026公投」
  await expect(page.locator('.tile')).toHaveCount(n - 1);
  await expect(page.locator('#collections .coll-n')).toHaveText(['0', '1', String(n - 1)]);
  // 「2026公投」拖到「2026地方選舉」的上半部：排到前面
  await page
    .locator('#collections .coll')
    .nth(1)
    .dragTo(page.locator('#collections .coll').first(), { targetPosition: { x: 20, y: 4 } });
  await expect(page.locator('#collections .coll-name')).toHaveText(['2026公投', '2026地方選舉', '未歸類']);
  await page.click('#collections .coll >> nth=0 >> .coll-pick');
  await expect(page.locator('.tile')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#runs-title')).toHaveText('2026公投');
  await page.click(`[data-run="${run}"]`);
  await expect(page.locator('#collection-back')).toHaveText('2026公投');
  await page.click('#collection-back');
  await expect(page.locator('#runs-title')).toHaveText('2026公投');
  // 雙擊改名；刪除分區時分析回到未歸類
  await page.dblclick('#collections .coll >> nth=0 >> .coll-pick');
  await page.fill('#collections input.coll-input', '2026全國性公投');
  await page.press('#collections input.coll-input', 'Enter');
  await expect(page.locator('#collections .coll-name').first()).toHaveText('2026全國性公投');
  await page.hover('#collections .coll >> nth=0');
  await page.click('#collections .coll >> nth=0 >> [data-delete-collection]');
  await expect(page.locator('.coll-ask')).toContainText('1 筆分析會移到未歸類');
  await page.click('[data-delete-collection-ok]');
  await expect(page.locator('#collections .coll-name')).toHaveText(['2026地方選舉', '未歸類']);
  await expect(page.locator('#runs-title')).toHaveText('未歸類');
  await expect(page.locator('.tile')).toHaveCount(n);
  expect(errors).toEqual([]);
});
