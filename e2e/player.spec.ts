// 影片與逐字稿同步（YouTube 播放器用替身）
import { expect, test } from '@playwright/test';
import { Fakes, sleep, startSite, stubYouTube } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;
let ytRun = '';
let pasteRun = '';

const post = (m: string, u: string, b?: unknown) =>
  fetch(site.url + u, {
    method: m,
    headers: { 'content-type': 'application/json' },
    body: b === undefined ? undefined : JSON.stringify(b),
  }).then((r) => r.json());

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  // 每段 30 句：逐字稿夠長，才會捲動
  fakes.text = Array.from({ length: 30 }, (_, i) => `这是第${i}句话的内容。`).join('');
  site = await startSite(fakes, { seconds: 250 });
  ytRun = (
    await post('POST', '/api/transcript', { url: 'https://www.youtube.com/watch?v=abcdefghijk', candidates: [] })
  ).runId;
  for (let i = 0; i < 200; i++) {
    const g = await post('GET', `/api/runs/${ytRun}`);
    if (g.run.stages.transcript.status !== 'running') break;
    await sleep(100);
  }
  // 舊的「貼上逐字稿」紀錄：沒有影片
  pasteRun = (await post('POST', '/api/runs', { source: { kind: 'paste', title: '貼上的逐字稿' } })).run.id;
  await post('PUT', `/api/runs/${pasteRun}/transcript`, {
    title: '貼上的逐字稿',
    cues: [
      { start: 0, end: 4, text: '第一行。' },
      { start: 4, end: 8, text: '第二行。' },
    ],
  });
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => stubYouTube(page));

test('the current line follows the video time, and a click on a time seeks there', async ({ page }) => {
  await page.goto(`${site.url}/runs/${ytRun}?step=speakers`);
  await expect(page.locator('.fake-player')).toBeVisible();
  const lines = page.locator('#transcript .line');
  expect(await lines.count()).toBeGreaterThan(50);
  const start = async (i: number) =>
    Number(
      await lines
        .nth(i)
        .getAttribute('data-i')
        .then(() => lines.nth(i).locator('.ts').getAttribute('data-seek')),
    );
  // 播放到第 5 句
  const t5 = await start(5);
  await page.evaluate((t) => ((window as unknown as { __yt: { time: number } }).__yt.time = t + 0.01), t5);
  await expect(page.locator('#transcript .line.current')).toHaveAttribute('data-i', '5');
  // 點第 40 句的時間：跳到那裡，那一句成為目前這句並捲進畫面
  const t40 = await start(40);
  await lines.nth(40).locator('.ts').click();
  expect(await page.evaluate(() => (window as unknown as { __yt: { seeks: number[] } }).__yt.seeks)).toEqual([t40]);
  await expect(page.locator('#transcript .line.current')).toHaveAttribute('data-i', '40');
  await expect(lines.nth(40)).toBeInViewport();
});

test('scrolling the transcript by hand stops following; 跟隨播放 resumes it', async ({ page }) => {
  await page.goto(`${site.url}/runs/${ytRun}?step=speakers`);
  await expect(page.locator('.fake-player')).toBeVisible();
  await expect(page.locator('#follow')).toHaveCount(0);
  const box = page.locator('#transcript');
  await box.hover();
  await page.mouse.wheel(0, 300);
  await expect(page.locator('#follow')).toBeVisible();
  // 不跟隨時，播放到很後面的句子也不會捲過去
  const lines = page.locator('#transcript .line');
  const last = (await lines.count()) - 1;
  const tLast = Number(await lines.nth(last).locator('.ts').getAttribute('data-seek'));
  await page.evaluate((t) => ((window as unknown as { __yt: { time: number } }).__yt.time = t + 0.01), tLast);
  await expect(page.locator('#transcript .line.current')).toHaveAttribute('data-i', String(last));
  await sleep(500);
  await expect(lines.nth(last)).not.toBeInViewport();
  // 跟隨播放：捲到目前這一句，按鈕消失
  await page.click('#follow');
  await expect(lines.nth(last)).toBeInViewport();
  await expect(page.locator('#follow')).toHaveCount(0);
});

test('a source without video shows no player and still lists the transcript', async ({ page }) => {
  await page.goto(`${site.url}/runs/${pasteRun}?step=speakers`);
  await expect(page.locator('#transcript .line')).toHaveCount(2);
  await expect(page.locator('#player-wrap')).toHaveCount(0);
});
