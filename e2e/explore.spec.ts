// 探索頁：從政見摘要打開全螢幕的畫布（上面只有逐字稿），面板先開在發言組成；全部顯示；回應鏈模式選鏈畫出連線、滑鼠移到連線上看說明；
// 點文章裡的單位選鏈、Esc 和點空白取消；換模式清掉連線；攻擊模式點一格一次看一句；小地圖移動畫布；結論模式選候選人和主張、取消時畫布停在原地；
// 回到政見摘要。還沒分析的一筆只有說明
import { expect, test, type Page } from '@playwright/test';
import { consoleErrors, Fakes, startSite, stubYouTube, splitUnits } from './support.ts';

let fakes: Fakes;
let site: Awaited<ReturnType<typeof startSite>>;

test.beforeAll(async () => {
  fakes = await new Fakes().start();
  site = await startSite(fakes, { env: { ANALYSIS_BATCH: '200' } });
});
test.afterAll(async () => {
  await site?.stop();
  fakes?.close();
});
test.beforeEach(async ({ page }) => {
  fakes.reset();
  await stubYouTube(page);
  await page.setViewportSize({ width: 1400, height: 900 });
});

const worldY = (page: Page) => page.locator('.ex-world').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f);
// 一條連線中間的點（畫面座標）
const midOf = (page: Page, i: number) =>
  page.locator('path.hit').nth(i).evaluate((el) => {
    const p = el as SVGPathElement;
    const q = p.getPointAtLength(p.getTotalLength() / 2);
    const m = p.getScreenCTM()!;
    return { x: q.x * m.a + m.e, y: q.y * m.d + m.f };
  });

test('explore an analyzed run: fit, chains with lines and their details, units, the mini-map, a conclusion idea and back', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = page.url().split('?')[0];
  await splitUnits(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  await page.click('#start-summary');
  await expect(page.locator('.summary-cand').first()).toBeVisible({ timeout: 30000 });

  // 政見摘要做完，卡片左邊（其他步驟放「下一步」的地方）是「探索」：打開全螢幕的畫布，沒有頁首
  await page.goto(runUrl + '?step=summary');
  await expect(page.locator('#step-summary-head .actions > #open-explore.btn.primary.next')).toBeVisible();
  await page.goto(runUrl + '?step=analysis');
  await expect(page.locator('#open-explore')).toHaveCount(0); // 逐句分類這一步沒有
  await page.goto(runUrl + '?step=summary');
  await page.click('#open-explore');
  await expect(page).toHaveURL(runUrl + '/explore');
  await expect(page.locator('#explore')).toBeVisible();
  await expect(page.locator('.site-head')).toHaveCount(0);
  await expect(page.locator('[data-unit]').first()).toBeVisible();

  // 每個單位自己一行：同一段的單位都從文章欄的左邊開始，一個在另一個下面
  const lefts = await page.locator('[data-para]').filter({ has: page.locator('[data-unit] + [data-unit]') }).first().locator('[data-unit]').evaluateAll((els) => els.map((e) => { const r = e.getClientRects()[0]; return { x: r.left, top: r.top, bottom: r.bottom }; }));
  expect(lefts.length).toBeGreaterThan(1);
  for (let i = 1; i < lefts.length; i++) {
    expect(Math.abs(lefts[i].x - lefts[0].x)).toBeLessThan(1);
    expect(lefts[i].top).toBeGreaterThanOrEqual(lefts[i - 1].bottom - 1);
  }

  // 畫布上只有文章；面板一打開是發言組成（統計和段落篩選）
  await expect(page.locator('.ex-world #ex-article')).toHaveCount(1);
  await expect(page.locator('.ex-world .comp, .ex-world #exchanges, .ex-world [data-idea]')).toHaveCount(0);
  await expect(page.locator('[data-mode="composition"]')).toHaveAttribute('aria-selected', 'true');
  const nCands = await page.locator('#explore-panel #comp .comp-card').count();
  expect(nCands).toBeGreaterThan(1);
  // 範例沒有分段落：標題只有「發言組成」，沒有段落的切換和篩選按鈕（有段落時 ‹ › 換段落，在真的分析上看過）
  await expect(page.locator('#section-title')).toHaveText('發言組成');
  await expect(page.locator('#section-next, #section-filter')).toHaveCount(0);

  // 全部顯示：整篇文章在視窗裡，在面板右邊
  await page.click('#fit-all');
  await page.waitForTimeout(400);
  const stage = (await page.locator('.ex-stage').boundingBox())!;
  const panel = (await page.locator('#explore-panel').boundingBox())!;
  const ab = (await page.locator('#ex-article').boundingBox())!;
  expect(ab.x >= panel.x + panel.width && ab.y >= stage.y - 1 && ab.x + ab.width <= stage.x + stage.width + 1 && ab.y + ab.height <= stage.y + stage.height + 1).toBe(true);

  // 回應鏈模式一次一條：先是全部討論點的清單（沒有交鋒表）；按 › 選第一條；n 個單位畫 n − 1 條線，線的一端在單位那一行的高度
  await page.click('[data-mode="chains"]');
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();
  await expect(page.locator('#explore-panel #exchange-counts')).toHaveCount(0);
  await page.click('#chain-next');
  await expect(page.locator('#chain-count')).toHaveText(/^1 \/ \d+$/);
  // 上一條、下一條是一個圈：第一條往前是統計，統計往前是最後一條，最後一條往後是統計
  const nChains = Number((await page.locator('#chain-count').textContent())!.split('/')[1]);
  await page.click('#chain-prev');
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();
  await expect(page.locator('#chain-count')).toHaveText(`${nChains} 個`);
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await page.click('#chain-prev');
  await expect(page.locator('#chain-count')).toHaveText(`${nChains} / ${nChains}`);
  await page.click('#chain-next');
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();
  await page.click('#chain-next');
  await expect(page.locator('#chain-count')).toHaveText(`1 / ${nChains}`);
  await expect(page.locator('#chain-current')).toHaveCount(1);
  const size = Number(await page.locator('#chain-current .size').getAttribute('data-size'));
  await expect(page.locator('path.hit')).toHaveCount(size - 1);
  await expect(page.locator('.u.lit')).toHaveCount(size);
  await expect(page.locator('[data-chain-unit]')).toHaveCount(size);
  const first = await page.locator('[data-chain-unit]').nth(1).getAttribute('data-chain-unit');
  await page.waitForTimeout(400);
  const end = await page.locator('path.hit').first().evaluate((el) => {
    const p = el as SVGPathElement;
    const q = p.getPointAtLength(0);
    const m = p.getScreenCTM()!;
    return q.y * m.d + m.f;
  });
  const childEdge = (await page.locator('path.hit').first().getAttribute('data-edge'))!.split('>')[0];
  const ub = await page.locator(`[data-unit="${childEdge}"]`).evaluate((el) => {
    const r = el.getClientRects()[0];
    return r.top + r.height / 2;
  });
  expect(Math.abs(end - ub)).toBeLessThan(3);

  // 清單裡點鏈的一個單位：畫布移到那裡、標成焦點；文章欄縮放到剛好放進面板和小地圖中間（兩邊各留 72，左邊放連線）、置中，那一句在高度中間
  await page.locator(`[data-chain-unit="${first}"]`).click();
  await expect(page.locator(`[data-unit="${first}"]`)).toHaveClass(/focus/);
  await page.waitForTimeout(400);
  const fb = (await page.locator(`[data-unit="${first}"]`).boundingBox())!;
  expect(fb.y > stage.y && fb.y < stage.y + stage.height).toBe(true);
  const pb = (await page.locator('#explore-panel').boundingBox())!;
  const mb = (await page.locator('#ex-minimap').boundingBox())!;
  const col = (await page.locator('#ex-article').boundingBox())!;
  expect(Math.abs(col.x - (pb.x + pb.width + 16 + 72))).toBeLessThan(2);
  expect(Math.abs(col.x + col.width - (mb.x - 16 - 72))).toBeLessThan(2);
  const fr = await page.locator(`[data-unit="${first}"]`).evaluate((el) => { const r = el.getClientRects()[0]; return r.top + r.height / 2; });
  expect(Math.abs(fr - (stage.y + stage.height / 2))).toBeLessThan(2);

  // 滑鼠移到連線上：浮動卡片寫著兩個單位（範例只有申論：攻擊和對它的回應），沒有判斷
  const m = await midOf(page, 0);
  await page.mouse.move(m.x, m.y);
  await expect(page.locator('#edge-card')).toBeVisible();
  await expect(page.locator('#edge-card .chip, #edge-card .vd-chip, #edge-card .vd-ico')).toHaveCount(0); // 沒有角色的標籤，沒有回答判斷
  await expect(page.locator('#edge-card .ec-arrow')).toHaveText('↓ 回應');
  await page.mouse.move(stage.x + stage.width - 300, stage.y + 20);
  await expect(page.locator('#edge-card')).toHaveCount(0);

  // 上一個、下一個（先取消點的單位：點了單位，‹ › 只在它的討論點之間換）
  await page.keyboard.press('Escape');
  await page.click('#chain-next');
  const sel = await page.locator('#chain-current').getAttribute('data-chain');
  await page.click('#chain-next');
  await expect(page.locator('#chain-current')).not.toHaveAttribute('data-chain', sel!);
  await page.click('#chain-prev');
  await expect(page.locator('#chain-current')).toHaveAttribute('data-chain', sel!);

  // 收起來只剩標題列，再展開
  await page.click('#panel-fold');
  await expect(page.locator('#chain-body')).toHaveCount(0);
  await expect(page.locator('#chain-count')).toBeVisible();
  await expect(page.locator('[data-mode="attacks"]')).toBeVisible();
  await page.click('#panel-fold');
  await expect(page.locator('#chain-current')).toHaveAttribute('data-chain', sel!);

  // Esc 取消；點文章裡鏈上的單位就選那條鏈；點空白的地方取消
  await page.keyboard.press('Escape');
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await expect(page.locator('path.hit')).toHaveCount(0);
  const inChain = page.locator('.u.chain').first();
  await inChain.scrollIntoViewIfNeeded().catch(() => {});
  await inChain.dispatchEvent('click');
  await expect(page.locator('#chain-current')).toHaveCount(1);
  await expect(page.locator('.u.lit').first()).toBeVisible();
  await page.mouse.click(stage.x + 12, stage.y + stage.height - 12); // 左下角：面板下面的空白
  await expect(page.locator('.u.lit')).toHaveCount(0);

  // 換模式清掉選的鏈和連線，畫布不動
  await page.click('#chain-next');
  await expect(page.locator('path.hit').first()).toBeAttached();
  await page.waitForTimeout(400);
  const beforeSwitch = await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform);
  await page.click('[data-mode="attacks"]');
  await expect(page.locator('path.hit')).toHaveCount(0);
  await expect(page.locator('.u.lit')).toHaveCount(0);
  expect(await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform)).toBe(beforeSwitch);

  // 攻擊模式：點一格，一次一句攻擊；標出攻擊和回應，每個回應一條線連到攻擊；畫布移到那一句；回到表格
  const cellBtn = page.locator('#explore-panel [data-cell]').first();
  const n = Number(await cellBtn.textContent());
  await cellBtn.click();
  await expect(page.locator('#attack-count')).toHaveText(`1 / ${n}`);
  const atk = (await page.locator('#attack-current').getAttribute('data-attack'))!;
  await expect(page.locator(`[data-unit="${atk}"]`)).toHaveClass(/focus/);
  const replies = await page.locator('#attack-body .ep-unit[data-attack-unit]').count();
  await expect(page.locator('.u.lit')).toHaveCount(1 + replies);
  await expect(page.locator('path.hit')).toHaveCount(replies);
  await page.waitForTimeout(400);
  const atb = (await page.locator(`[data-unit="${atk}"]`).boundingBox())!;
  expect(atb.y > stage.y && atb.y < stage.y + stage.height).toBe(true);
  if (n > 1) {
    await page.click('#attack-next');
    await expect(page.locator('#attack-count')).toHaveText(`2 / ${n}`);
    await expect(page.locator('#attack-current')).not.toHaveAttribute('data-attack', atk);
  }
  await page.click('#attack-back');
  await expect(page.locator('#explore-panel [data-cell]').first()).toBeVisible();
  await expect(page.locator('.u.lit')).toHaveCount(0);

  // 小地圖：點下半部，畫布往下移
  const y0 = await worldY(page);
  const mm = (await page.locator('#ex-minimap svg').boundingBox())!;
  await page.mouse.click(mm.x + mm.width / 2, mm.y + mm.height * 0.85);
  expect(await worldY(page)).toBeLessThan(y0);

  // 結論模式：換候選人；點一項主張，標出依據的單位（不畫線）、上一句和下一句
  await page.click('[data-mode="conclusion"]');
  // ‹ 候選人 › 是一個圈：按 nCands 次下一位回到第一位
  const candNow = () => page.locator('[data-idea-cand]').getAttribute('data-idea-cand');
  const firstCand = await candNow();
  for (let i = 0; i < nCands; i++) await page.click('#idea-cand-next');
  expect(await candNow()).toBe(firstCand);
  await page.click('#idea-cand-next');
  expect(await candNow()).not.toBe(firstCand);
  const idea = page.locator('#conclusion-body [data-idea]').first();
  const count = Number((await idea.locator('.n').textContent())!.replace(/\D/g, ''));
  const atConclusion = await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform);
  await idea.click();
  await expect(page.locator('#idea-current')).toBeVisible();
  await expect(page.locator('.u.lit')).toHaveCount(count);
  await expect(page.locator('path.hit')).toHaveCount(0);
  await expect(page.locator('[data-idea-unit]')).toHaveCount(count);
  await expect(page.locator('#idea-count')).toHaveText(`第 1 / ${count} 句`);
  if (count > 1) {
    await page.click('#idea-next');
    await expect(page.locator('#idea-count')).toHaveText(`第 2 / ${count} 句`);
  }
  // 取消：回到主張清單，畫布停在最後看的那一句，不移回點主張時的地方
  await page.waitForTimeout(400);
  const atSource = await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform);
  expect(atSource).not.toBe(atConclusion);
  await page.click('#idea-cancel');
  await expect(page.locator('#idea-current')).toHaveCount(0);
  await expect(page.locator('#conclusion-body [data-idea]').first()).toBeVisible();
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform)).toBe(atSource);

  // 回到政見摘要
  await page.click('#explore-back');
  await expect(page).toHaveURL(runUrl + '?step=summary');
  await expect(page.locator('.site-head')).toBeVisible();
  await expect(page.locator('#open-explore')).toBeVisible();
  expect(errors).toEqual([]);
});

test('discussion points: a read-only graph in the 討論點 tab of step 4, the same points in the explore page, and a clicked unit shows its point', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = page.url().split('?')[0];
  const runId = runUrl.split('/runs/')[1];
  await splitUnits(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  const analysis = async () => (await (await fetch(`${site.url}/api/runs/${runId}`)).json()).analysis;

  // 第 4 步的「討論點」分頁（網址的 ?tab= 直接打開）：清單、第一個討論點的圖
  await page.goto(runUrl + '?step=analysis&tab=points');
  await expect(page.locator('#results-tabs [data-tab="points"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#points-hint')).toContainText('每個討論點是一件被爭論的事');
  const n = await page.locator('#point-list [data-point-row]').count();
  expect(n).toBeGreaterThanOrEqual(2);
  await expect(page.locator('#points-count')).toHaveText(String(n));
  await expect(page.locator('[data-point-row="p1"]')).toHaveAttribute('aria-current', 'true');
  const size = await page.locator('#track-graph [data-point-unit]').count();
  expect(size).toBeGreaterThanOrEqual(2);
  // 範例只有申論：模擬的連線是一句攻擊和對它的回應。圖：方塊是單位，攻擊在上面一層，回應在下一層，中間一條線
  await expect(page.locator('#track-graph .role')).toHaveCount(0); // 方塊上沒有角色的標籤
  await expect(page.locator('#track-graph [data-point-unit]').first()).toHaveAttribute('data-layer', '0');
  await expect(page.locator('#track-graph [data-point-unit]').nth(1)).toHaveAttribute('data-layer', '1');
  await expect(page.locator('#point-tree, [data-depth]')).toHaveCount(0);
  // 圖沒有自己的上下捲動：整頁只有一個捲軸
  expect(await page.locator('#track-graph').evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  // 滑鼠指著回應的方塊：左邊那一欄換成「回應的是」和它回應的單位，清單藏起來，圖上的方塊不動；一離開清單就回來。沒有浮在圖上的條
  {
    const reply = page.locator('#track-graph [data-point-unit]').nth(1);
    const parentId = (await page.locator('#track-graph [data-point-unit]').first().getAttribute('data-point-unit'))!;
    const spots = () => page.locator('#track-graph [data-point-unit]').evaluateAll((els) => els.map((e) => [(e as HTMLElement).offsetLeft, (e as HTMLElement).offsetTop, (e as HTMLElement).offsetHeight]));
    const before = await spots();
    const colH = async () => Math.round((await page.locator('.pt-list').boundingBox())!.height);
    const listH = await colH();
    expect(listH).toBe(page.viewportSize()!.height - 84); // 這一欄的高度固定：視窗扣掉頁首
    await expect(page.locator('#replied-units')).toHaveCount(0);
    await reply.hover({ position: { x: 20, y: 10 } });
    await expect(page.locator(`#replied-units [data-replied-unit="${parentId}"]`)).toBeVisible();
    await expect(page.locator('#replied-units .ru-h')).toHaveText('回應的是');
    await expect(page.locator('#point-list')).toBeHidden();
    await expect(page.locator('#replied-strip, .tg-ctx')).toHaveCount(0);
    expect(await spots()).toEqual(before);
    expect(await colH()).toBe(listH); // 換成「回應的是」高度不變
    const col = (await page.locator('.pt-list').boundingBox())!;
    expect(Math.round(col.width)).toBe(300);
    await page.mouse.move(0, 0);
    await expect(page.locator('#replied-units')).toHaveCount(0);
    await expect(page.locator('#point-list')).toBeVisible();
  }
  // 整個網站同一個欄寬：1200px 的欄、左右留白 16px（內容 1168px）。三個分頁、上面的步驟卡片和頁首都一樣寬、同一個左邊；手機上不會左右捲
  {
    const was = page.viewportSize()!;
    await page.setViewportSize({ width: 1440, height: 900 });
    const frame = async () => { const b = (await page.locator('.rpanel').boundingBox())!; return [Math.round(b.x), Math.round(b.width)]; };
    const points = await frame();
    expect(points).toEqual([136, 1168]);
    for (const t of ['stats', 'units']) {
      await page.click(`#results-tabs [data-tab="${t}"]`);
      expect(await frame()).toEqual(points);
    }
    for (const part of ['#step-analyze .step-head', '.site-head .wrap > *:first-child']) expect(Math.round((await page.locator(part).first().boundingBox())!.x)).toBe(136);
    expect(Math.round((await page.locator('#step-analyze .step-head').boundingBox())!.width)).toBe(1168);
    expect(Math.round((await page.locator('#results-tabs').boundingBox())!.x)).toBe(136);
    await page.click('#results-tabs [data-tab="points"]');
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.setViewportSize(was);
    await page.mouse.move(0, 0);
  }
  // 同一輪裡回應同一句攻擊的單位疊成一疊：一疊對一疊只有一條線（不是每個回應一條），那條線的名字是「下面那一疊>上面那一疊」
  const stackOf = await page.locator('#track-graph [data-point-unit]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-point-unit'), e.getAttribute('data-stack-of')]));
  const stacks = [...new Set(stackOf.map(([, st]) => st))];
  expect(stacks[0]).toBe(stackOf[0][0]); // 一疊的編號是它第一個單位的編號
  expect(stacks.length).toBe(2);
  expect(stackOf.slice(1).every(([, st]) => st === stacks[1])).toBe(true);
  await expect(page.locator('#track-graph path.tg-hit')).toHaveCount(1);
  await expect(page.locator('#track-graph path.tg-hit')).toHaveAttribute('data-edge', `${stacks[1]}>${stacks[0]}`);
  // 兩個單位以上的一疊後面有一塊底，包住整疊
  await expect(page.locator('#track-graph .tg-stack')).toHaveCount(size > 2 ? 1 : 0);
  if (size > 2) {
    await expect(page.locator('#track-graph .tg-stack')).toHaveAttribute('data-stack', stacks[1]!);
    const back = (await page.locator('#track-graph .tg-stack').boundingBox())!;
    for (const k of [1, size - 1]) {
      const b = (await page.locator('#track-graph [data-point-unit]').nth(k).boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(back.y);
      expect(b.y + b.height).toBeLessThanOrEqual(back.y + back.height + 1);
    }
    // 一疊裡的單位由上到下，不重疊
    const [one, two] = await Promise.all([1, 2].map(async (k) => (await page.locator('#track-graph [data-point-unit]').nth(k).boundingBox())!));
    expect(two.y).toBeGreaterThanOrEqual(one.y + one.height);
    expect(two.x).toBe(one.x);
  }
  const [upper, lower] = await Promise.all([0, 1].map(async (k) => (await page.locator('#track-graph [data-point-unit]').nth(k).boundingBox())!));
  expect(lower.y).toBeGreaterThanOrEqual(upper.y + upper.height); // 下一層在上一層的方塊下面，不重疊
  // 滑鼠移到線上：那條線標出來（模擬的連線沒有句子，所以沒有標出來的句子）
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(0);
  await page.locator('#track-graph path.tg-hit').first().dispatchEvent('pointerenter');
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(1);
  await expect(page.locator('#track-graph mark[data-answered-span]')).toHaveCount(0);
  await page.locator('#track-graph path.tg-hit').first().dispatchEvent('pointerleave');
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(0);
  const title = (await page.locator('#point-title').textContent())!;
  expect(title.length).toBeGreaterThan(0);
  const id = (await page.locator('#track-graph [data-point-unit]').last().getAttribute('data-point-unit'))!;
  // 連線是唯讀的：沒有勾選單、標題欄、「這不是回應」
  await expect(page.locator('#points-section input, #points-section [data-point-picker], #points-section [data-unlink], #points-section [data-restore], #point-loose')).toHaveCount(0);
  // 時間：影片從那裡播
  await expect(page.locator(`#track-graph [data-point-unit="${id}"] button.ts`)).toBeVisible();
  // 存的是每個單位的連線，沒有舊的結構
  const a = await analysis();
  expect(a.links.length).toBeGreaterThan(0);
  expect(a.points.length).toBe(n);
  for (const gone of ['roles', 'replies', 'hostActs', 'followUps', 'sections']) expect(gone in a).toBe(false);

  // 手機：清單在上面，內容在下面，頁面不會左右捲
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('[data-point-row="p1"]');
  const list = (await page.locator('.pt-list').boundingBox())!;
  const detail = (await page.locator('#point-detail').boundingBox())!;
  expect(detail.y).toBeGreaterThanOrEqual(list.y + list.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1400, height: 900 });
  // 重新載入：還是討論點分頁
  await page.reload();
  await expect(page.locator('#results-tabs [data-tab="points"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#point-title')).toHaveText(title);

  // 單位清單沒有「交鋒」欄
  await page.click('#results-tabs [data-tab="units"]');
  await expect(page.locator('#sentence-list td.act-cell')).toHaveCount(0);

  // 探索頁：同樣的討論點（標題、單位），唯讀
  await page.goto(runUrl + '/explore');
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await expect(page.locator('[data-mode="chains"]')).toHaveText('討論點');
  await page.click('[data-mode="chains"]');
  await expect(page.locator('.u.chain').first()).toBeVisible();
  await expect(page.locator('#chain-count')).toHaveText(`${n} 個`);
  await expect(page.locator('[data-chain-row="p1"]')).toContainText(title);
  await page.click('[data-chain-row="p1"]');
  await expect(page.locator('#chain-name')).toHaveText(title);
  await expect(page.locator('#chain-count')).toHaveText(`1 / ${n}`);
  await expect(page.locator('[data-tree-row]')).toHaveCount(size);
  await expect(page.locator('[data-tree-row] .role')).toHaveCount(0);
  await page.click(`[data-chain-unit="${id}"]`);
  await expect(page.locator('#explore select, [data-unlink], [data-restore], [data-point-picker], .edit-mark, #chain-body a')).toHaveCount(0);

  // 點畫布上只在一個討論點的單位：顯示它的討論點，沒有 ‹ ›；Esc 回到全部
  await page.keyboard.press('Escape');
  await page.locator(`.u[data-unit="${id}"]`).dispatchEvent('click');
  await expect(page.locator('#chain-scope')).toHaveText('這個單位的討論點');
  await expect(page.locator('#chain-current')).toHaveAttribute('data-chain', 'p1');
  await expect(page.locator('#chain-prev, #chain-next, #chain-count')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#chain-scope')).toHaveCount(0);
  await expect(page.locator('#chain-count')).toHaveText(`${n} 個`);

  // 手機：一樣的規則
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(`.u[data-unit="${id}"]`).dispatchEvent('click');
  await expect(page.locator('#chain-scope')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a run that is not analyzed has only a note and a link back', async ({ page }) => {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = page.url().split('?')[0];
  await page.goto(runUrl + '/explore');
  await expect(page.locator('#explore-not-done')).toContainText('分析還沒做完');
  await expect(page.locator('#explore')).toHaveCount(0);
  await page.click('#explore-not-done a');
  await expect(page).toHaveURL(runUrl);
});

// 有影片的一筆：範例的逐字稿和講者，加上影片編號，切好單位、分析完
async function runWithVideo(page: Page) {
  const post = (m: string, u: string, b: unknown) => fetch(site.url + u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
  const sampleJson = await (await fetch(site.url + '/sample.json')).json();
  const candidates = sampleJson.candidates.map((c: { name: string; number?: number }, i: number) => ({ id: `c${i + 1}`, number: c.number ?? null, name: c.name }));
  const id = (await post('POST', '/api/runs', { source: { kind: 'sample', videoId: 'abcdefghijk', title: '有影片的一筆' } })).run.id;
  await post('PUT', `/api/runs/${id}/transcript`, { title: '有影片的一筆', videoId: 'abcdefghijk', cues: sampleJson.cues });
  await post('PUT', `/api/runs/${id}/speakers`, { candidates, speakers: sampleJson.speakers });
  await page.goto(`${site.url}/runs/${id}?step=units`);
  await page.click('#start-units');
  await expect(page.locator('#to-analysis')).toBeVisible({ timeout: 30000 });
  await page.click('#to-analysis');
  await page.click('#analyze');
  await expect(page.locator('#attack-details')).toBeVisible({ timeout: 30000 });
  return id as string;
}
const yt = (page: Page) => page.evaluate(() => (window as unknown as { __yt: { time: number; seeks: number[]; playing: boolean } }).__yt);
const playing = (page: Page) => page.locator('#ex-article .u.playing');

test('the video tab: a double click plays from a unit in any tab, the playing unit is marked and followed, other tabs keep it playing, folding pauses it', async ({ page }) => {
  const errors = consoleErrors(page);
  const id = await runWithVideo(page);
  await page.goto(`${site.url}/runs/${id}/explore`);
  await expect(page.locator('[data-unit]').first()).toBeVisible();

  // 影片是第五個分頁；一打開還是發言組成，影片藏著
  await expect(page.locator('#explore-panel [role="tab"]')).toHaveText(['發言組成', '討論點', '攻擊', '結論', '影片']);
  await expect(page.locator('[data-mode="composition"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#explore-video')).toBeHidden();
  await page.click('[data-mode="video"]');
  await expect(page.locator('#explore-video .fake-player')).toBeVisible();
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#video-time')).toHaveCount(0);
  await expect(playing(page)).toHaveCount(0);

  // 點一下什麼都不做；連點兩下，影片從那裡播，那一句標成正在播
  const unit = page.locator('[data-unit]').nth(6);
  const uid = await unit.getAttribute('data-unit');
  await unit.click();
  expect((await yt(page)).seeks).toHaveLength(0);
  await unit.dblclick();
  let s = await yt(page);
  expect(s.seeks).toHaveLength(1);
  expect(s.playing).toBe(true);
  await expect(playing(page)).toHaveAttribute('data-unit', uid!);
  await expect(page.locator('#minimap-playing')).toHaveCount(1);
  expect(await page.evaluate(() => String(window.getSelection()))).toBe('');

  // 影片播到很後面：跟隨時畫布跟過去
  const y0 = await worldY(page);
  await page.evaluate(() => ((window as unknown as { __yt: { time: number } }).__yt.time = 100000));
  const last = await page.locator('[data-unit]').last().getAttribute('data-unit');
  await expect(playing(page)).toHaveAttribute('data-unit', last!);
  await expect.poll(() => worldY(page)).not.toBe(y0);
  await page.waitForTimeout(400);

  // 拖曳畫布：跟隨關掉；影片換到別的單位，畫布不動
  const box = (await page.locator('.ex-viewport').boundingBox())!;
  await page.mouse.move(box.x + box.width - 200, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 200, box.y + 500, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'false');
  const y1 = await worldY(page);
  await page.evaluate((t) => ((window as unknown as { __yt: { time: number } }).__yt.time = t), s.seeks[0] + 0.01);
  await expect(playing(page)).toHaveAttribute('data-unit', uid!);
  await page.waitForTimeout(400);
  expect(await worldY(page)).toBe(y1);
  // 按跟隨：畫布移到正在播的單位
  await page.click('#follow');
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => worldY(page)).not.toBe(y1);

  // 回應鏈：影片藏起來但繼續播；點一下鏈上的一句選鏈，不動影片；清單點一下移過去（跟隨關掉），連點兩下才播（跟隨打開）
  await page.click('[data-mode="chains"]');
  await expect(page.locator('#explore-video')).toBeHidden();
  expect((await yt(page)).playing).toBe(true);
  await page.click('#chain-next');
  const n = (await yt(page)).seeks.length;
  const second = page.locator('[data-chain-unit]').nth(1);
  const cid = await second.getAttribute('data-chain-unit');
  await second.click();
  expect((await yt(page)).seeks).toHaveLength(n);
  await second.dblclick();
  expect((await yt(page)).seeks).toHaveLength(n + 1);
  await expect(playing(page)).toHaveAttribute('data-unit', cid!);
  await page.click('[data-mode="video"]');
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'true');

  // 收起面板：暫停；展開之後還在，沒有自己開始播
  await page.click('#panel-fold');
  await expect(page.locator('#explore-video')).toBeHidden();
  expect((await yt(page)).playing).toBe(false);
  await page.click('#panel-fold');
  await expect(page.locator('#explore-video .fake-player')).toBeVisible();
  expect((await yt(page)).playing).toBe(false);
  expect(errors).toEqual([]);
});

test('the explore page without a video has no video area; when the player script fails the plain embed shows and says it does not follow', async ({ page }) => {
  // 範例沒有影片
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = page.url().split('?')[0];
  await splitUnits(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  await page.goto(runUrl + '/explore');
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await expect(page.locator('#explore-video, [data-mode="video"]')).toHaveCount(0);
  await page.locator('[data-unit]').nth(3).dblclick(); // 沒有影片，連點兩下也不會壞
  await expect(page.locator('#ex-article .u.playing')).toHaveCount(0);

  // 有影片但播放器的程式載不進來：一般嵌入加說明，沒有跟隨
  const id = await runWithVideo(page);
  await page.unroute('https://www.youtube.com/iframe_api');
  await page.route('https://www.youtube.com/iframe_api', (r) => r.abort());
  await page.route('https://www.youtube.com/embed/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>embed</p>' }));
  await page.goto(`${site.url}/runs/${id}/explore`);
  await page.click('[data-mode="video"]');
  await expect(page.locator('#explore-video iframe')).toBeVisible();
  await expect(page.locator('#video-no-sync')).toContainText('影片無法跟著文字同步');
  await expect(page.locator('#follow')).toHaveCount(0);
});

// 文章裡看得到的單位（在面板右邊、視窗裡面）：candidate 是候選人的（有類別），否則是主持人的
async function visibleUnit(page: Page, candidate: boolean) {
  const pick = await page.locator(candidate ? '[data-unit]:not([data-fn=""])' : '[data-unit][data-fn=""]').evaluateAll((els) => {
    const panel = document.getElementById('explore-panel')!.getBoundingClientRect();
    for (const e of els) {
      const r = e.getClientRects()[0];
      if (r && r.left > panel.right + 20 && r.top > 120 && r.bottom < window.innerHeight - 200 && r.width > 40) return { id: (e as HTMLElement).dataset.unit!, x: r.left + 12, y: r.top + r.height / 2 };
    }
    return null;
  });
  expect(pick).not.toBeNull();
  return pick!;
}

test('the unit card: a 1-second rest on a candidate unit shows its category and topic with confidences; the changes of the user; no card for short hovers, the moderator, keyboard focus; leaving and dragging close it', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = page.url().split('?')[0];
  await splitUnits(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  await page.goto(runUrl + '/explore');
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('[data-unit][title]')).toHaveCount(0); // 沒有瀏覽器的提示
  const card = page.locator('#unit-card');
  const u = await visibleUnit(page, true);

  // 停不到 1 秒：沒有卡片
  await page.mouse.move(u.x, u.y);
  await page.waitForTimeout(400);
  await page.mouse.move(5, 300);
  await page.waitForTimeout(1000);
  await expect(card).toHaveCount(0);

  // 停 1 秒：卡片在這一句旁邊，有講者和時間、類別和主題，各有信心；沒有回應鏈的結果
  await page.mouse.move(u.x, u.y);
  await page.waitForTimeout(600);
  await expect(card).toHaveCount(0);
  await expect(card).toBeVisible({ timeout: 1500 });
  await expect(card).toHaveAttribute('data-unit-card', u.id);
  await expect(card.locator('.uc-who')).toContainText(/・\d+:\d\d/);
  await expect(card.locator('[data-field="function"] .uc-v')).toHaveText(/^(自我宣揚|攻擊|防禦|其他)$/);
  await expect(card.locator('[data-field="topic"] .uc-v')).toHaveText(/^(政策|人格|無)$/);
  await expect(card.locator('.uc-conf')).toHaveText([/^信心 \d+%$/, /^信心 \d+%$/]);
  await expect(card.locator('.uc-model')).toHaveCount(0);
  await expect(card).not.toContainText('回答');
  const cb = (await card.boundingBox())!;
  expect(Math.abs(cb.x - (u.x - 12))).toBeLessThan(2); // 從這一句開頭的地方開始
  expect(cb.y).toBeGreaterThan(u.y); // 在這一句下面

  // 離開：收起來
  await page.mouse.move(5, 300);
  await expect(card).toHaveCount(0);

  // 拖曳畫布：收起來，拖曳中不會打開
  await page.mouse.move(u.x, u.y);
  await expect(card).toBeVisible({ timeout: 1500 });
  await page.mouse.down();
  await page.mouse.move(u.x, u.y + 40, { steps: 4 });
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(1300);
  await expect(card).toHaveCount(0);
  await page.mouse.up();
  await page.click('#fit-all');
  await page.mouse.move(5, 300);
  await page.waitForTimeout(500);

  // 主持人：沒有卡片
  const m = await visibleUnit(page, false);
  await page.mouse.move(m.x, m.y);
  await page.waitForTimeout(1300);
  await expect(card).toHaveCount(0);
  await page.mouse.move(5, 300);

  // 鍵盤移到一句：沒有卡片
  const k = await visibleUnit(page, true);
  await page.locator(`[data-unit="${k.id}"]`).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
  await page.waitForTimeout(1300);
  await expect(card).toHaveCount(0);

  // 使用者改了類別：卡片顯示改過的類別，和模型原本的答案、信心
  await page.mouse.move(k.x, k.y);
  await expect(card).toBeVisible({ timeout: 1500 });
  const model = (await card.locator('[data-field="function"] .uc-v').getAttribute('data-value'))!;
  const conf = (await card.locator('[data-field="function"] .uc-conf').textContent())!.replace('信心 ', '');
  const other = model === 'defense' ? 'attack' : 'defense';
  await page.goto(runUrl + '?step=analysis&tab=units');
  await page.locator(`select.fn-select[data-override="${k.id}"]`).selectOption(other);
  await page.waitForTimeout(800); // 改的分類存好
  await page.goto(runUrl + '/explore');
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await page.waitForTimeout(500);
  const k2 = await page.locator(`[data-unit="${k.id}"]`).evaluate((el) => { const r = el.getClientRects()[0]; return { x: r.left + 12, y: r.top + r.height / 2 }; });
  await page.mouse.move(k2.x, k2.y);
  await expect(card).toBeVisible({ timeout: 1500 });
  await expect(card.locator('[data-field="function"] .uc-v')).toHaveAttribute('data-value', other);
  await expect(card.locator('[data-model="function"]')).toContainText(`使用者改過，模型：`);
  await expect(card.locator('[data-model="function"]')).toContainText(conf);
  expect(errors).toEqual([]);
});

// 範例切好單位、分析完，打開探索頁
async function analyzedExplore(page: Page) {
  await page.goto(site.url + '/');
  await page.click('#load-sample');
  await expect(page).toHaveURL(/\/runs\//);
  const runUrl = page.url().split('?')[0];
  await splitUnits(page);
  await page.click('#analyze');
  await expect(page.locator('[data-step="analysis"] .bc[data-state="done"]')).toHaveCount(1, { timeout: 30000 });
  await page.goto(runUrl + '/explore');
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await page.waitForTimeout(500);
  return runUrl;
}
const zoomPct = async (page: Page) => Number((await page.locator('#zoom-pct').textContent())!.replace('%', ''));
// 最長的一條鏈在清單裡的位置
async function longestChain(page: Page) {
  const sizes = (await page.locator('[data-chain-row] .cl-size').allTextContents()).map((t) => Number(t.replace(/\D/g, '')));
  return sizes.indexOf(Math.max(...sizes));
}

test('on a phone: the panel is a bottom sheet that folds to a peek, the top bar stays on one line, and a selected chain stays readable', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await analyzedExplore(page);

  // 上面一列不換行：標題一行（太長是「…」），縮放按鈕是圖示（名稱在 aria-label），都在畫面裡
  const bar = (await page.locator('.ex-bar').boundingBox())!;
  expect(bar.height).toBeLessThan(64);
  const h1 = (await page.locator('.ex-bar h1').boundingBox())!;
  expect(h1.height).toBeLessThan(28);
  expect(h1.width).toBeGreaterThan(60);
  for (const id of ['#explore-back', '#zoom-out', '#zoom-in', '#fit-all']) {
    const b = (await page.locator(id).boundingBox())!;
    expect(b.height).toBeLessThanOrEqual(40);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
  }
  await expect(page.locator('#fit-all')).toHaveAccessibleName('全部顯示');
  await expect(page.locator('#explore-back')).toHaveAccessibleName('回到政見摘要');
  // 沒有小地圖；文章欄在畫面裡，字看得清楚
  await expect(page.locator('#ex-minimap')).toHaveCount(0);
  const col = (await page.locator('#ex-article').boundingBox())!;
  expect(col.x).toBeGreaterThanOrEqual(0);
  expect(col.x + col.width).toBeLessThanOrEqual(390);
  expect(await zoomPct(page)).toBeGreaterThanOrEqual(65);

  // 面板是底部的抽屜：全寬、貼著下面；收起來只露出把手、分頁和 ‹ › 那一列
  const sheet = page.locator('#explore-panel');
  let sb = (await sheet.boundingBox())!;
  expect(sb.x).toBe(0);
  expect(sb.width).toBe(390);
  expect(Math.abs(sb.y + sb.height - 844)).toBeLessThan(1);
  expect(sb.height).toBeGreaterThan(300);
  await page.click('#panel-fold');
  await expect(page.locator('#composition-body')).toHaveCount(0);
  await expect(page.locator('#panel-fold')).toHaveAttribute('aria-expanded', 'false');
  sb = (await sheet.boundingBox())!;
  expect(sb.height).toBeLessThan(160);
  expect(Math.abs(sb.y + sb.height - 844)).toBeLessThan(1);
  await expect(page.locator('[data-mode="chains"]')).toBeVisible();
  // 點把手展開；往下滑收起；再點收起按鈕展開
  await page.click('#sheet-handle');
  await expect(page.locator('#composition-body')).toBeVisible();
  const hb = (await page.locator('#sheet-handle').boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + 80, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#composition-body')).toHaveCount(0);
  await page.click('#panel-fold');
  await expect(page.locator('#composition-body')).toBeVisible();

  // 鍵盤 Tab 到抽屜下面的一句：畫布把它移到抽屜上面，有焦點框
  const sheetTop = (await sheet.boundingBox())!.y;
  const under = await page.locator('[data-unit]').evaluateAll((els, top) => {
    const i = els.findIndex((e) => e.getBoundingClientRect().top > top);
    return i > 0 ? [(els[i - 1] as HTMLElement).dataset.unit!, (els[i] as HTMLElement).dataset.unit!] : null;
  }, sheetTop);
  expect(under).not.toBeNull();
  await page.locator(`[data-unit="${under![0]}"]`).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator(`[data-unit="${under![1]}"]`)).toBeFocused();
  await page.waitForTimeout(500);
  const kb = (await page.locator(`[data-unit="${under![1]}"]`).boundingBox())!;
  expect(kb.y + kb.height).toBeLessThan(sheetTop);
  expect(kb.y).toBeGreaterThan(bar.y + bar.height - 1);
  expect(await page.locator(`[data-unit="${under![1]}"]`).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');

  // 選最長的一條鏈：縮放不小於看得清楚的 65%，第一句在抽屜上面看得到
  await page.click('[data-mode="chains"]');
  const pick = await longestChain(page);
  const row = page.locator('[data-chain-row]').nth(pick);
  const root = (await row.getAttribute('data-chain-row'))!;
  await row.click();
  await expect(page.locator('#chain-current')).toHaveAttribute('data-chain', root);
  await page.waitForTimeout(500);
  expect(await zoomPct(page)).toBeGreaterThanOrEqual(65);
  const top = (await sheet.boundingBox())!.y;
  const firstUnit = (await page.locator('[data-chain-unit]').first().getAttribute('data-chain-unit'))!;
  const fb = (await page.locator(`[data-unit="${firstUnit}"]`).boundingBox())!;
  expect(fb.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  expect(fb.y).toBeLessThan(top);
  // 點樹裡的一句：也一樣看得清楚，在抽屜上面
  const last = (await page.locator('[data-tree-row]').last().getAttribute('data-tree-row'))!;
  await page.click(`[data-chain-unit="${last}"]`);
  await page.waitForTimeout(500);
  expect(await zoomPct(page)).toBeGreaterThanOrEqual(65);
  const lb = (await page.locator(`[data-unit="${last}"]`).boundingBox())!;
  expect(lb.y + lb.height / 2).toBeLessThan(top);
  expect(lb.y).toBeGreaterThan(bar.y + bar.height - 1);
  expect(errors).toEqual([]);
});

test('on a wide screen: the column clears the mini-map, a selected chain fits at a readable zoom, the line card stays in the window, and only keyboard focus shows a ring', async ({ page }) => {
  const errors = consoleErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await analyzedExplore(page);

  // 一打開：100%，文章欄在面板右邊、小地圖左邊（不跑到小地圖下面）
  expect(await zoomPct(page)).toBe(100);
  const col = (await page.locator('#ex-article').boundingBox())!;
  const map = (await page.locator('#ex-minimap').boundingBox())!;
  const panel = (await page.locator('#explore-panel').boundingBox())!;
  expect(col.x + col.width).toBeLessThanOrEqual(map.x - 16);
  expect(col.x).toBeGreaterThanOrEqual(panel.x + panel.width + 16);

  // 鍵盤的焦點：焦點色 2 px 的框；滑鼠點一句沒有框
  const ids = await page.locator('[data-unit]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.unit!));
  await page.locator(`[data-unit="${ids[2]}"]`).focus();
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement!); return { id: (document.activeElement as HTMLElement).dataset.unit, style: cs.outlineStyle, width: cs.outlineWidth }; });
  expect(ring).toEqual({ id: ids[3], style: 'solid', width: '2px' });
  const ub = (await page.locator(`[data-unit="${ids[3]}"]`).boundingBox())!;
  expect(ub.y).toBeGreaterThan(0); // 焦點移過去的那一句在畫面裡
  expect(ub.y + ub.height).toBeLessThan(900);
  await page.locator(`[data-unit="${ids[4]}"]`).click();
  expect(await page.locator(`[data-unit="${ids[4]}"]`).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');

  // 矮的視窗，選最長的一條鏈：整條鏈放進畫面；放不下就停在 65%，第一句在畫面裡
  await page.setViewportSize({ width: 1440, height: 520 });
  await page.waitForTimeout(300);
  await page.click('[data-mode="chains"]');
  const pick = await longestChain(page);
  await page.locator('[data-chain-row]').nth(pick).click();
  await page.waitForTimeout(500);
  const k = await zoomPct(page);
  expect(k).toBeGreaterThanOrEqual(65);
  const stage = (await page.locator('.ex-stage').boundingBox())!;
  const lit = await page.locator('.u.lit').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }));
  const allIn = lit.every((r) => r.top >= stage.y - 1 && r.bottom <= stage.y + stage.height + 1);
  expect(allIn || k === 65).toBe(true);
  const root = (await page.locator('[data-chain-unit]').first().getAttribute('data-chain-unit'))!;
  const rb = (await page.locator(`[data-unit="${root}"]`).boundingBox())!;
  expect(rb.y).toBeGreaterThanOrEqual(stage.y - 1);
  expect(rb.y).toBeLessThan(stage.y + stage.height);

  // 線的卡片：線靠近畫面下面時，卡片翻到上面，整張在視窗裡
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  let m = await midOf(page, 0);
  await page.mouse.move(1000, 450);
  await page.mouse.wheel(0, m.y - (900 - 40));
  await page.waitForTimeout(300);
  m = await midOf(page, 0);
  await page.mouse.move(m.x, m.y);
  const card = page.locator('#edge-card');
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS('visibility', 'visible');
  const cb = (await card.boundingBox())!;
  expect(cb.y).toBeGreaterThanOrEqual(0);
  expect(cb.y + cb.height).toBeLessThanOrEqual(900);
  expect(cb.x + cb.width).toBeLessThanOrEqual(1440);
  expect(cb.y + cb.height).toBeLessThan(m.y); // 在指標上面
  expect(errors).toEqual([]);
});
