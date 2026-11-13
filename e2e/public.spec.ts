// 公開網站（靜態）：用虛構的 examples 建置，用一般的靜態檔案伺服器服務，再在瀏覽器裡檢查兩種頁面和它們的行為
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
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

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.txt': 'text/plain' };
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
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-public.mjs')], { cwd: ROOT, env: { ...process.env, EXAMPLES_DIR: examples, PUBLIC_OUT: out }, stdio: 'pipe' });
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
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>' }));
  return urls;
}
const only = (urls: string[]) => urls.filter((u) => !u.startsWith(base) && !u.startsWith('https://www.youtube.com/') && !u.startsWith('https://i.ytimg.com/') && !u.startsWith('https://fonts.') && !u.startsWith('data:'));

test('home: the cards come newest first, and a card opens its analysis page', async ({ page }) => {
  const urls = await watch(page);
  await page.goto(base + '/');
  await expect(page.locator('h1')).toHaveText('政見發表會逐句分析');
  await expect(page.locator('#runs-count')).toHaveText('共 3 場');
  expect(await page.locator('a.tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).toEqual(FIXTURE_IDS);
  await expect(page.locator('a.tile').first()).toContainText('新港市長候選人電視政見發表會');
  await expect(page.locator('a.tile').first()).toContainText('2026/10/29 發布');
  await page.locator('a.tile').first().click();
  await expect(page).toHaveURL(`${base}/a/${FIXTURE_IDS[0]}/`);
  await expect(page.locator('h1')).toHaveText('新港市長候選人電視政見發表會');
  expect(only(urls)).toEqual([]);
  expect(urls.some((u) => u.includes('/api/'))).toBe(false);
});

test('the analysis page has its parts in order and none of the editing parts', async ({ page }) => {
  await watch(page);
  await page.goto(`${base}/a/${FIXTURE_IDS[0]}/`);
  const order = await page.locator('main h2').allTextContents();
  expect(order).toEqual(['政見摘要', '發言組成', '攻擊誰', '逐句分類']);
  await expect(page.locator('#published')).toHaveText('2026/10/29 發布');
  await expect(page.locator('.pchip')).toHaveCount(3);
  await expect(page.locator('[data-export], select, .notice, #publish-control')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/信心|建議複查|下載/);
  await expect(page.locator('#attack-details')).toBeVisible();
  await page.click('#atk-next');
  await expect(page.locator('#atk-index')).toHaveText('2 / 2');
});

test('the teleprompter follows the video, a click seeks, and the floating card shows on hover', async ({ page }) => {
  await watch(page);
  await page.goto(`${base}/a/${FIXTURE_IDS[0]}/`);
  await expect(page.locator('.fake-player')).toBeVisible();
  await page.evaluate(() => ((window as unknown as { __yt: { time: number } }).__yt.time = 46));
  await expect(page.locator('.prow.current')).toHaveAttribute('data-row', '2'); // s2 在 45 秒開始
  await page.evaluate(() => ((window as unknown as { __yt: { time: number } }).__yt.time = 126));
  await expect(page.locator('.prow.current')).toHaveAttribute('data-row', '6');
  // 目前這句在捲動區域裡（不是整個頁面的視窗）
  await expect
    .poll(async () => {
      const b = await page.locator('#prompter').boundingBox();
      const c = await page.locator('.prow.current .psent').boundingBox();
      return !!b && !!c && c.y >= b.y - 1 && c.y + c.height <= b.y + b.height + 1;
    })
    .toBe(true);

  await page.locator('[data-sentence="s3"]').click();
  expect(await page.evaluate(() => (window as unknown as { __yt: { seeks: number[] } }).__yt.seeks)).toEqual([65]);
  await expect(page.locator('.prow.current')).toHaveAttribute('data-row', '3');

  await page.locator('[data-sentence="s4"]').hover();
  await expect(page.locator('#hover-card')).toContainText('防禦方式');
  await expect(page.locator('#hover-card')).toContainText('否認');
  await page.locator('[data-sentence="s3"]').hover();
  await expect(page.locator('#hover-card')).toContainText('攻擊對象');
  await expect(page.locator('#hover-card')).toContainText('林志明');
  // 卡片不蓋住目前這一句（目前這句是 s3；移到 s4 時卡片不在它上面）
  // 等平滑捲動停下來，再量位置
  await expect
    .poll(async () => {
      const a = await page.locator('#prompter').evaluate((e) => e.scrollTop);
      await page.waitForTimeout(150);
      return a === (await page.locator('#prompter').evaluate((e) => e.scrollTop));
    })
    .toBe(true);
  await page.mouse.move(5, 5);
  await page.locator('[data-sentence="s5"]').hover();
  await expect(page.locator('#hover-card')).toBeVisible();
  const card = await page.locator('#hover-card').boundingBox();
  const cur = await page.locator('.prow.current .psent').boundingBox();
  expect(card && cur && (card.x >= cur.x + cur.width - 1 || card.y >= cur.y + cur.height - 1 || card.y + card.height <= cur.y + 1)).toBe(true);
  await page.mouse.move(5, 5);
  await expect(page.locator('#hover-card')).toHaveCount(0);
});

test('a time in the summary scrolls to the video and plays from that sentence', async ({ page }) => {
  await watch(page);
  await page.goto(`${base}/a/${FIXTURE_IDS[0]}/`);
  await expect(page.locator('.fake-player')).toBeVisible();
  await page.locator('[data-cand="c1"] .ts').first().click();
  expect(await page.evaluate(() => (window as unknown as { __yt: { seeks: number[] } }).__yt.seeks)).toEqual([25]);
  await expect(page.locator('#stage-video')).toBeInViewport();
});

test('an id that is not published: the page says so and links home', async ({ page }) => {
  await watch(page);
  const res = await page.goto(`${base}/a/00000000-0000-4000-8000-000000000000/`);
  expect(res?.status()).toBe(404); // 靜態主機的 404.html
  await expect(page.locator('#not-found')).toContainText('找不到這筆分析');
  await page.click('#not-found a');
  await expect(page).toHaveURL(base + '/');
  await expect(page.locator('a.tile')).toHaveCount(FIXTURE_IDS.length);
});

test('at 375 px neither page scrolls sideways', async ({ page }) => {
  await watch(page);
  await page.setViewportSize({ width: 375, height: 800 });
  for (const url of [`${base}/`, `${base}/a/${FIXTURE_IDS[0]}/`]) {
    await page.goto(url);
    await expect(page.locator('h1')).toBeVisible();
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(w.sw).toBeLessThanOrEqual(w.cw);
  }
});

test.describe('touch', () => {
test.use({ hasTouch: true });
test('phone width: a debate with exchanges shows them; tapping a question shows its whole chain and a tap elsewhere closes it; a debate without exchanges shows no panel', async ({ page }) => {
  await watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/a/${FIXTURE_IDS[2]}/`);
  expect(await page.locator('main h2').allTextContents()).toEqual(['發言組成', '攻擊誰', '交鋒', '逐句分類']);
  await expect(page.locator('#exchanges select')).toHaveCount(0);
  const q = page.locator('[data-sentence="s3"]');
  await q.scrollIntoViewIfNeeded();
  await q.tap();
  await expect(page.locator('#hc-chain')).toBeVisible();
  expect(await page.locator('#hc-chain [data-step]').evaluateAll((els) => els.map((e) => e.getAttribute('data-step')))).toEqual(['s3', 's4', 's5', 's7', 's8', 's9']);
  const box = await page.locator('#hover-card').boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390 + 1); // 卡片不會超出手機畫面
  await page.locator('h1').tap();
  await expect(page.locator('#hover-card')).toHaveCount(0);
  // 沒有交鋒的一筆：沒有交鋒的區塊
  await page.goto(`${base}/a/${FIXTURE_IDS[1]}/`);
  await expect(page.locator('h1')).toHaveText('鄉長補選政見發表會');
  await expect(page.locator('#exchanges')).toHaveCount(0);
});
});
