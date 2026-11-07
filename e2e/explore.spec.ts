// 探索頁：從政見摘要打開全螢幕的畫布（上面只有逐字稿），面板先開在發言組成；全部顯示；回應鏈模式選鏈畫出連線、滑鼠移到連線上看說明；
// 點文章裡的單位選鏈、Esc 和點空白取消；換模式清掉連線；攻擊模式點一格一次看一句；小地圖移動畫布；結論模式選候選人和主張、取消移回去；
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

  // 回應鏈模式一次一條：先是交鋒表和說明；按 › 選第一條；n 個單位畫 n − 1 條線，線的一端在單位那一行的高度
  await page.click('[data-mode="chains"]');
  await expect(page.locator('#chain-hint')).toBeVisible();
  await expect(page.locator('#explore-panel #exchange-counts')).toBeVisible();
  await page.click('#chain-next');
  await expect(page.locator('#chain-count')).toHaveText(/^1 \/ \d+$/);
  // 上一條、下一條是一個圈：第一條往前是統計，統計往前是最後一條，最後一條往後是統計
  const nChains = Number((await page.locator('#chain-count').textContent())!.split('/')[1]);
  await page.click('#chain-prev');
  await expect(page.locator('#chain-hint')).toBeVisible();
  await expect(page.locator('#chain-count')).toHaveText(`${nChains} 條`);
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await page.click('#chain-prev');
  await expect(page.locator('#chain-count')).toHaveText(`${nChains} / ${nChains}`);
  await page.click('#chain-next');
  await expect(page.locator('#explore-panel #exchange-counts')).toBeVisible();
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

  // 清單裡點鏈的一個單位：畫布移到那裡、標成焦點
  await page.locator(`[data-chain-unit="${first}"]`).click();
  await expect(page.locator(`[data-unit="${first}"]`)).toHaveClass(/focus/);
  await page.waitForTimeout(400);
  const fb = (await page.locator(`[data-unit="${first}"]`).boundingBox())!;
  expect(fb.y > stage.y && fb.y < stage.y + stage.height).toBe(true);

  // 滑鼠移到連線上：浮動卡片寫著回應和兩個單位
  const m = await midOf(page, 0);
  await page.mouse.move(m.x, m.y);
  await expect(page.locator('#edge-card')).toBeVisible();
  await expect(page.locator('#edge-card')).toContainText('回應');
  await page.mouse.move(stage.x + stage.width - 300, stage.y + 20);
  await expect(page.locator('#edge-card')).toHaveCount(0);

  // 使用者判斷「沒有回答」的問題：那條線的卡片寫著判斷（範例沒有分段落，模型沒有判斷，先用 API 存一個使用者的判斷）
  const [child, parent] = (await page.locator('path.hit').first().getAttribute('data-edge'))!.split('>');
  const speaker = await page.locator(`[data-unit="${child}"]`).evaluate((el) => (el.closest('[data-para]') as HTMLElement).dataset.speaker);
  const runId = runUrl.split('/runs/')[1];
  const put = await fetch(`${site.url}/api/runs/${runId}/overrides`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ edits: { [`${parent}:${speaker}`]: { answered: 'none', nonReply: 'political_point' } } }) });
  expect(put.ok).toBe(true);
  await page.reload();
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await page.click('[data-mode="chains"]');
  await page.locator(`[data-unit="${child}"]`).dispatchEvent('click');
  await page.locator(`[data-chain-unit="${child}"]`).click();
  await page.waitForTimeout(400);
  const edge = page.locator(`path.hit[data-edge="${child}>${parent}"]`);
  const em = await edge.evaluate((el) => {
    const p = el as SVGPathElement;
    const q = p.getPointAtLength(p.getTotalLength() / 2);
    const m = p.getScreenCTM()!;
    return { x: q.x * m.a + m.e, y: q.y * m.d + m.f };
  });
  await page.mouse.move(em.x, em.y);
  await expect(page.locator('#edge-card')).toContainText('沒有回答');
  await expect(page.locator('#edge-card')).toContainText('轉而談自己的政治論點');

  // 上一條、下一條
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
  // 取消：回到主張清單，畫布移回點主張時的地方，不停在最後看的那一句
  await page.waitForTimeout(400);
  expect(await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform)).not.toBe(atConclusion);
  await page.click('#idea-cancel');
  await expect(page.locator('#idea-current')).toHaveCount(0);
  await expect(page.locator('#conclusion-body [data-idea]').first()).toBeVisible();
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await expect.poll(() => page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform)).toBe(atConclusion);

  // 回到政見摘要
  await page.click('#explore-back');
  await expect(page).toHaveURL(runUrl + '?step=summary');
  await expect(page.locator('.site-head')).toBeVisible();
  await expect(page.locator('#open-explore')).toBeVisible();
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
