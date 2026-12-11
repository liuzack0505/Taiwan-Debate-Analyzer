// 公開網站（靜態）：用虛構的 examples 建置，用一般的靜態檔案伺服器服務，再在瀏覽器裡檢查兩種頁面和它們的行為
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { FIXTURE_IDS, writeExamples } from '../test/helpers/examples.ts';
import { stubYouTube } from './support.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const out = path.join(mkdtempSync(path.join(tmpdir(), 'debate-public-e2e-')), 'site');
let server: Server;
let base = '';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.txt': 'text/plain',
};
// 和靜態主機一樣：網址對到檔案；資料夾回 index.html；找不到回 404.html（狀態 404）
function serve(dir: string): Promise<Server> {
  const s = createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.join(dir, url);
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    let status = 200;
    if (!file.startsWith(dir) || !existsSync(file)) {
      file = path.join(dir, '404.html');
      status = 404;
    }
    res.writeHead(status, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((r) => s.listen(0, '127.0.0.1', () => r(s)));
}

test.beforeAll(async () => {
  test.setTimeout(240000);
  const examples = writeExamples();
  // 分區：第一場和第三場在「2026地方選舉」，第二場不在任何一區（其他）
  writeFileSync(
    path.join(examples, 'collections.json'),
    JSON.stringify([{ id: 's1', name: '2026地方選舉', runs: [FIXTURE_IDS[0], FIXTURE_IDS[2]] }]),
  );
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-public.mjs')], {
    cwd: ROOT,
    env: { ...process.env, EXAMPLES_DIR: examples, PUBLIC_OUT: out },
    stdio: 'pipe',
  });
  server = await serve(out);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  server?.close();
});

// 這個網站只能讀自己的檔案和 YouTube：記下所有請求
async function watch(page: Page) {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await stubYouTube(page);
  await page.route('https://i.ytimg.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>',
    }),
  );
  return urls;
}
const only = (urls: string[]) =>
  urls.filter(
    (u) =>
      !u.startsWith(base) &&
      !u.startsWith('https://www.youtube.com/') &&
      !u.startsWith('https://i.ytimg.com/') &&
      !u.startsWith('https://fonts.') &&
      !u.startsWith('data:'),
  );

test('home: the first collection is open, its cards come in title (stroke) order, and a card opens its analysis page', async ({
  page,
}) => {
  const urls = await watch(page);
  await page.goto(base + '/');
  await expect(page.locator('h1')).toHaveText('政見發表會逐句分析');
  await expect(page.locator('#h-runs')).toHaveText('2026地方選舉');
  await expect(page.locator('#runs-count')).toHaveText('共 2 場');
  // 市長候選人辯論會（市 5 畫）排在新港市長候選人電視政見發表會（新 13 畫）前面，和發佈的先後無關
  expect(await page.locator('a.tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).toEqual([
    FIXTURE_IDS[2],
    FIXTURE_IDS[0],
  ]);
  await expect(page.locator('a.tile').nth(1)).toContainText('新港市長候選人電視政見發表會');
  await expect(page.locator('a.tile').nth(1)).toContainText('2026/10/29 發布');
  await page.locator('a.tile').nth(1).click();
  await expect(page).toHaveURL(`${base}/a/${FIXTURE_IDS[0]}/`);
  await expect(page.locator('h1')).toHaveText('新港市長候選人電視政見發表會');
  expect(only(urls)).toEqual([]);
  expect(urls.some((u) => u.includes('/api/'))).toBe(false);
});

test('collections: a click shows another one and puts it in the address; the address opens it; the analysis page links back to its collection', async ({
  page,
}) => {
  await watch(page);
  await page.goto(base + '/');
  await expect(page.locator('#collections .pub-coll')).toHaveText(['2026地方選舉2', '其他1']);
  await page.click('[data-collection="other"]');
  await expect(page).toHaveURL(`${base}/?collection=other`);
  await expect(page.locator('#h-runs')).toHaveText('其他');
  expect(await page.locator('a.tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).toEqual([
    FIXTURE_IDS[1],
  ]);
  await page.reload();
  await expect(page.locator('#h-runs')).toHaveText('其他');
  await page.locator('a.tile').first().click();
  await expect(page.locator('#back-home')).toHaveText('其他');
  await page.goto(`${base}/a/${FIXTURE_IDS[2]}/`);
  await expect(page.locator('#back-home')).toHaveText('2026地方選舉');
  await page.click('#back-home');
  await expect(page).toHaveURL(`${base}/?collection=s1`);
  await expect(page.locator('#h-runs')).toHaveText('2026地方選舉');
});

test('on a phone the collections are one row of buttons above the cards', async ({ page }) => {
  await watch(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(base + '/');
  const [a, b] = await page.locator('#collections .pub-coll').all();
  const [ba, bb] = [await a.boundingBox(), await b.boundingBox()];
  expect(Math.abs(ba!.y - bb!.y)).toBeLessThan(2); // 同一排
  const tile = await page.locator('a.tile').first().boundingBox();
  expect(tile!.y).toBeGreaterThan(ba!.y + ba!.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('the statistics page has its parts in order, no video, plain-text times and none of the editing parts', async ({
  page,
}) => {
  const urls = await watch(page);
  await page.goto(`${base}/a/${FIXTURE_IDS[0]}/`);
  const order = await page.locator('main h2').allTextContents();
  expect(order).toEqual(['政見摘要', '發言組成', '攻擊誰']);
  await expect(page.locator('#published')).toHaveText('2026/10/29 發布');
  await expect(page.locator('.pchip')).toHaveCount(3);
  await expect(page.locator('#open-explore')).toHaveText('探索');
  await expect(
    page.locator(
      '[data-export], select, .notice, #publish-control, #summary-actions, iframe, #sentence-list, button.ts',
    ),
  ).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/信心|建議複查|下載|重新產生|開始分析/);
  await expect(page.locator('#attack-details')).toBeVisible();
  await page.click('#atk-next');
  await expect(page.locator('#atk-index')).toHaveText('2 / 2');
  expect(
    await page
      .locator('#attack-details .ts')
      .first()
      .evaluate((e) => e.tagName),
  ).toBe('SPAN');
  expect(
    await page
      .locator('#policy-summary .idea .ts')
      .first()
      .evaluate((e) => e.tagName),
  ).toBe('SPAN');
  expect(only(urls)).toEqual([]);
  expect(urls.some((u) => u.includes('/api/'))).toBe(false);
});

test('the explore button opens the read-only explore page, and its back link returns to the statistics page', async ({
  page,
}) => {
  const urls = await watch(page);
  await page.goto(`${base}/a/${FIXTURE_IDS[2]}/`);
  expect(await page.locator('main h2').allTextContents()).toEqual(['發言組成', '攻擊誰']);
  await expect(page.locator('#exchanges')).toHaveCount(0);
  await page.click('#open-explore');
  await expect(page).toHaveURL(`${base}/a/${FIXTURE_IDS[2]}/explore/`);
  await expect(page.locator('#explore h1')).toHaveText('市長候選人辯論會');
  await expect(page.locator('.site-head')).toHaveCount(0); // 全螢幕：沒有頁首
  await expect(page.locator('#explore')).toContainText('請問兩位候選人，怎麼改善大家的通勤？');
  // 討論點：畫布是第一個討論點的圖（和本機一樣），方塊的按鈕到逐字稿；沒有任何修改的控制項
  await page.click('[data-mode="chains"]');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'graph');
  await expect(page.locator('[data-chain-row="p1"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#chain-name')).toHaveText('改善通勤的做法');
  await expect(page.locator('#ex-graph [data-point-unit]')).toHaveCount(5);
  await expect(page.locator('#ex-graph [data-point-unit="s2"]')).toHaveAttribute('data-layer', '0');
  await expect(page.locator('#ex-graph [data-point-unit] .role, [data-tree-row]')).toHaveCount(0); // 沒有角色的標籤，沒有樹
  await expect(page.locator('#ex-graph path.tg-hit').first()).toBeAttached();
  await expect(page.locator('path.hit')).toHaveCount(0); // 逐字稿上沒有討論點的連線
  await page.waitForTimeout(500);
  await expect(page.locator('#ex-article')).toBeHidden();
  await page.click('[data-locate="s4"]');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await expect(page.locator('.u[data-unit="s4"]')).toHaveClass(/focus/);
  await page.locator('.u[data-unit="s5"]').dispatchEvent('click');
  await expect(page.locator('#ex-graph .tg-node.arrived')).toHaveAttribute('data-point-unit', 's5');
  await expect(page.locator('.vd-sum, .vd-ico, .vd-chip, #verdict-legend, [data-verdict-key]')).toHaveCount(0); // 沒有回答判斷
  await expect(
    page.locator(
      '[data-unlink], [data-restore], #explore select, #chain-edit-hint, .edit-mark, [data-point-picker], #chain-body a',
    ),
  ).toHaveCount(0);
  // 其他分頁都打得開
  for (const m of ['attacks', 'conclusion', 'composition']) {
    await page.click(`[data-mode="${m}"]`);
    await expect(page.locator(`[data-mode="${m}"]`)).toHaveAttribute('aria-selected', 'true');
  }
  await page.click('#explore-back');
  await expect(page).toHaveURL(`${base}/a/${FIXTURE_IDS[2]}/`);
  await expect(page.locator('#open-explore')).toBeVisible();
  expect(only(urls)).toEqual([]);
  expect(urls.some((u) => u.includes('/api/'))).toBe(false);
});

test('the hover card of the public explore page shows the confidence and no model line', async ({ page }) => {
  await watch(page);
  await page.goto(`${base}/a/${FIXTURE_IDS[2]}/explore/`);
  await page.locator('[data-unit="s2"]').first().hover();
  await expect(page.locator('#unit-card')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#unit-card')).toContainText('攻擊');
  await expect(page.locator('#unit-card [data-field="function"] .uc-conf')).toHaveText('信心 90%');
  await expect(page.locator('#unit-card')).not.toContainText(/模型|Jev|重選/);
  // 複查過的一句：類別沒換，信心和「Haiku已複查」；主題換了，只有「Haiku已複查」
  await page.mouse.move(5, 5);
  await page.locator('[data-unit="s1"]').first().hover();
  await expect(page.locator('#unit-card')).toHaveAttribute('data-unit-card', 's1', { timeout: 5000 });
  await expect(page.locator('#unit-card [data-field="function"] .uc-conf')).toHaveText('信心 90%・Haiku已複查');
  await expect(page.locator('#unit-card [data-field="topic"] .uc-conf')).toHaveText('Haiku已複查');
});

test('an id that is not published: both pages say so and link home', async ({ page }) => {
  await watch(page);
  const res = await page.goto(`${base}/a/00000000-0000-4000-8000-000000000000/`);
  expect(res?.status()).toBe(404); // 靜態主機的 404.html
  await expect(page.locator('#not-found')).toContainText('找不到這筆分析');
  await page.click('#not-found a');
  await expect(page).toHaveURL(base + '/');
  await expect(page.locator('a.tile')).toHaveCount(2); // 第一個分區
  await page.goto(`${base}/a/00000000-0000-4000-8000-000000000000/explore/`);
  await expect(page.locator('#not-found')).toContainText('找不到這筆分析');
  await expect(page.locator('#explore')).toHaveCount(0);
});

test('at 375 px no page scrolls sideways, and the explore panel is the bottom sheet', async ({ page }) => {
  await watch(page);
  await page.setViewportSize({ width: 375, height: 800 });
  for (const url of [`${base}/`, `${base}/a/${FIXTURE_IDS[0]}/`, `${base}/a/${FIXTURE_IDS[2]}/explore/`]) {
    await page.goto(url);
    await expect(page.locator('h1')).toBeVisible();
    const w = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(w.sw).toBeLessThanOrEqual(w.cw);
  }
  const panel = await page.locator('#explore-panel').boundingBox();
  expect(panel!.y + panel!.height).toBeGreaterThan(700); // 面板在畫面底部
  expect(Math.round(panel!.width)).toBe(375);
});
