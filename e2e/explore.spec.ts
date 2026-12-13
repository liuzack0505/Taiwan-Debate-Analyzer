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

const worldY = (page: Page) =>
  page.locator('.ex-world').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f);
const midOf = (page: Page, i: number, sel = 'path.hit') =>
  page
    .locator(sel)
    .nth(i)
    .evaluate((el) => {
      const p = el as SVGPathElement;
      const q = p.getPointAtLength(p.getTotalLength() / 2);
      const m = p.getScreenCTM()!;
      return { x: q.x * m.a + m.e, y: q.y * m.d + m.f };
    });

test('explore an analyzed run: fit, the graph of a point and its place in the transcript, attacks, the mini-map, a conclusion idea and back', async ({
  page,
}) => {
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

  await page.goto(runUrl + '?step=summary');
  await expect(page.locator('#step-summary-head .actions > #open-explore.btn.primary.next')).toBeVisible();
  await page.goto(runUrl + '?step=analysis');
  await expect(page.locator('#open-explore')).toHaveCount(0);
  await page.goto(runUrl + '?step=summary');
  await page.click('#open-explore');
  await expect(page).toHaveURL(runUrl + '/explore');
  await expect(page.locator('#explore')).toBeVisible();
  await expect(page.locator('.site-head')).toHaveCount(0);
  await expect(page.locator('[data-unit]').first()).toBeVisible();

  const lefts = await page
    .locator('[data-para]')
    .filter({ has: page.locator('[data-unit] + [data-unit]') })
    .first()
    .locator('[data-unit]')
    .evaluateAll((els) =>
      els.map((e) => {
        const r = e.getClientRects()[0];
        return { x: r.left, top: r.top, bottom: r.bottom };
      }),
    );
  expect(lefts.length).toBeGreaterThan(1);
  for (let i = 1; i < lefts.length; i++) {
    expect(Math.abs(lefts[i].x - lefts[0].x)).toBeLessThan(1);
    expect(lefts[i].top).toBeGreaterThanOrEqual(lefts[i - 1].bottom - 1);
  }

  await expect(page.locator('.ex-world #ex-article')).toHaveCount(1);
  await expect(page.locator('.ex-world .comp, .ex-world #exchanges, .ex-world [data-idea]')).toHaveCount(0);
  await expect(page.locator('[data-mode="composition"]')).toHaveAttribute('aria-selected', 'true');
  const nCands = await page.locator('#explore-panel #comp .comp-card').count();
  expect(nCands).toBeGreaterThan(1);
  await expect(page.locator('#section-title')).toHaveText('發言組成');
  await expect(page.locator('#section-next, #section-filter')).toHaveCount(0);

  await page.click('#fit-all');
  await page.waitForTimeout(400);
  const stage = (await page.locator('.ex-stage').boundingBox())!;
  const panel = (await page.locator('#explore-panel').boundingBox())!;
  const ab = (await page.locator('#ex-article').boundingBox())!;
  expect(
    ab.x >= panel.x + panel.width &&
      ab.y >= stage.y - 1 &&
      ab.x + ab.width <= stage.x + stage.width + 1 &&
      ab.y + ab.height <= stage.y + stage.height + 1,
  ).toBe(true);

  await page.click('[data-mode="chains"]');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'graph');
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();
  await expect(
    page.locator(
      '#chain-prev, #chain-next, #chain-count, #chain-scope, [data-tree-row], #explore-panel #exchange-counts',
    ),
  ).toHaveCount(0);
  const nChains = await page.locator('[data-chain-row]').count();
  expect(nChains).toBeGreaterThan(1);
  const row1 = page.locator('[data-chain-row]').first();
  await expect(row1).toHaveAttribute('aria-current', 'true');
  const p1 = (await row1.getAttribute('data-chain-row'))!;
  await expect(page.locator('#chain-name')).toHaveText((await row1.locator('.tx').textContent())!);
  const size = Number((await row1.locator('.cl-size').textContent())!.replace(/\D/g, ''));
  await expect(page.locator('#ex-graph')).toHaveAttribute('data-point', p1);
  await expect(page.locator('#ex-graph [data-point-unit]')).toHaveCount(size);
  await expect(page.locator('#ex-graph [data-locate]')).toHaveCount(size);
  await page.waitForTimeout(600);
  await expect(page.locator('#ex-article')).toBeHidden();
  await expect(page.locator('path.hit')).toHaveCount(0);
  const pb = (await page.locator('#explore-panel').boundingBox())!;
  const mb = (await page.locator('#ex-minimap').boundingBox())!;
  const boxAt = async (id: string) => (await page.locator(`#ex-graph [data-point-unit="${id}"]`).boundingBox())!;
  const unitIds = await page
    .locator('#ex-graph [data-point-unit]')
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.pointUnit!));
  const b0 = await boxAt(unitIds[0]);
  expect(b0.x).toBeGreaterThanOrEqual(pb.x + pb.width);
  expect(b0.x + b0.width).toBeLessThanOrEqual(mb.x);
  expect(b0.y).toBeGreaterThanOrEqual(stage.y);
  expect(b0.y).toBeLessThan(stage.y + stage.height);
  expect(Math.round(b0.width)).toBe(340);
  await expect(page.locator('#zoom-pct')).toHaveText('100%');
  await expect(page.locator('#ex-minimap svg rect[fill]')).toHaveCount(size);
  await expect(page.locator('#ex-minimap svg rect.band')).toHaveCount(0);

  await page.mouse.move(stage.x + stage.width - 300, stage.y + 300);
  await page.mouse.wheel(-6000, 0);
  await page.waitForTimeout(200);
  const g1 = (await page.locator('#ex-graph').boundingBox())!;
  expect(g1.x).toBeLessThan(stage.x + stage.width);
  await page.mouse.wheel(0, -6000);
  await page.waitForTimeout(200);
  const g2 = (await page.locator('#ex-graph').boundingBox())!;
  expect(g2.y).toBeLessThan(stage.y + stage.height);
  await expect(page.locator('#ex-article')).toBeHidden();
  await page.click('#fit-all');
  await page.waitForTimeout(400);
  const g3 = (await page.locator('#ex-graph').boundingBox())!;
  expect(
    g3.x >= pb.x + pb.width &&
      g3.y >= stage.y - 1 &&
      g3.x + g3.width <= stage.x + stage.width + 1 &&
      g3.y + g3.height <= stage.y + stage.height + 1,
  ).toBe(true);

  const panelH = (await page.locator('#explore-panel').boundingBox())!.height;
  const m = await midOf(page, 0, '#ex-graph path.tg-hit');
  const replier = (await page.locator('#ex-graph path.tg-hit').first().getAttribute('data-edge'))!.split('>')[0];
  const rb = await boxAt(replier);
  await page.mouse.move(m.x, m.y);
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await page.waitForTimeout(200);
  await expect(page.locator('#explore-panel #replied-units')).toHaveCount(0);
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();
  await page.mouse.click(m.x, m.y);
  await expect(page.locator('#explore-panel #replied-units')).toBeVisible();
  await expect(page.locator('#explore-panel #replied-units .ru-h')).toHaveText('回應的是');
  await expect(page.locator('#explore-panel #chain-list')).toBeHidden();
  expect(Math.abs((await page.locator('#explore-panel').boundingBox())!.height - panelH)).toBeLessThan(1);
  await expect(page.locator('#edge-card')).toHaveCount(0);
  await page.mouse.click(m.x, m.y);
  await expect(page.locator('#explore-panel #replied-units')).toHaveCount(0);
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();

  await page.mouse.click(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await expect(page.locator(`#ex-graph [data-point-unit="${replier}"]`)).toHaveClass(/picked/);
  const lockedIds = await page
    .locator('#explore-panel [data-replied-unit]')
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.repliedUnit));
  expect(lockedIds.length).toBeGreaterThan(0);
  await page.mouse.move(stage.x + stage.width - 300, stage.y + 20);
  const other = await boxAt(unitIds[0]);
  await page.mouse.move(other.x + other.width / 2, other.y + other.height / 2);
  expect(
    await page
      .locator('#explore-panel [data-replied-unit]')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.repliedUnit)),
  ).toEqual(lockedIds);
  await page.mouse.click(stage.x + stage.width - 300, stage.y + 20);
  await expect(page.locator('#explore-panel #replied-units')).toHaveCount(0);
  await expect(page.locator('#explore-panel #chain-list')).toBeVisible();

  const first = unitIds[1];
  await expect(page.locator(`[data-locate="${first}"]`)).toHaveAccessibleName('在逐字稿看');
  await page.click(`[data-locate="${first}"]`);
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await expect(page.locator(`[data-unit="${first}"]`)).toHaveClass(/focus/);
  await expect(page.locator('[data-mode="chains"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.u.lit')).toHaveCount(size);
  await page.waitForTimeout(600);
  await expect(page.locator('#ex-graph')).toBeHidden();
  await expect(page.locator('#ex-article')).toBeVisible();
  const col = (await page.locator('#ex-article').boundingBox())!;
  expect(Math.abs(col.x - (pb.x + pb.width + 16 + 72))).toBeLessThan(2);
  expect(Math.abs(col.x + col.width - (mb.x - 16 - 72))).toBeLessThan(2);
  const fr = await page.locator(`[data-unit="${first}"]`).evaluate((el) => {
    const r = el.getClientRects()[0];
    return r.top + r.height / 2;
  });
  expect(Math.abs(fr - (stage.y + stage.height / 2))).toBeLessThan(2);
  await expect(page.locator('#ex-minimap svg rect.mark')).toHaveCount(size);
  await page.mouse.move(stage.x + stage.width - 300, stage.y + 300);
  await page.mouse.wheel(6000, 0);
  await page.waitForTimeout(200);
  const a1 = (await page.locator('#ex-article').boundingBox())!;
  expect(a1.x + a1.width).toBeGreaterThan(stage.x);
  await expect(page.locator('#ex-graph')).toBeHidden();

  await page.locator(`.u[data-unit="${unitIds[0]}"]`).dispatchEvent('click');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'graph');
  await expect(page.locator('#ex-graph .tg-node.arrived')).toHaveAttribute('data-point-unit', unitIds[0]);
  await page.waitForTimeout(600);
  const back = await boxAt(unitIds[0]);
  expect(
    back.x >= pb.x + pb.width &&
      back.x + back.width <= stage.x + stage.width &&
      back.y >= stage.y &&
      back.y < stage.y + stage.height,
  ).toBe(true);
  await expect(page.locator('#ex-article')).toBeHidden();

  const row2 = page.locator('[data-chain-row]').nth(1);
  const p2 = (await row2.getAttribute('data-chain-row'))!;
  await row2.click();
  await expect(page.locator('#ex-graph')).toHaveAttribute('data-point', p2);
  await expect(row2).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#explore-panel #chain-list [data-chain-row]')).toHaveCount(nChains);
  await page.keyboard.press('Escape');
  await page.mouse.click(stage.x + 12, stage.y + stage.height - 12); // 左下角：面板下面的空白
  await expect(page.locator('#ex-graph')).toHaveAttribute('data-point', p2);

  await page.click('#panel-fold');
  await expect(page.locator('#chain-body')).toHaveCount(0);
  await expect(page.locator('#chain-name')).toBeVisible();
  await expect(page.locator('[data-mode="attacks"]')).toBeVisible();
  await page.click('#panel-fold');
  await expect(row2).toHaveAttribute('aria-current', 'true');

  const p2first = (await page.locator('#ex-graph [data-point-unit]').first().getAttribute('data-point-unit'))!;
  await page.click('[data-mode="attacks"]');
  await expect(page.locator('#ex-graph')).toHaveCount(0);
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await expect(page.locator('path.hit')).toHaveCount(0);
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await page.waitForTimeout(600);
  const pf = (await page.locator(`[data-unit="${p2first}"]`).boundingBox())!;
  expect(pf.y > stage.y && pf.y < stage.y + stage.height).toBe(true);
  await page.click('[data-mode="chains"]');
  await expect(page.locator('#ex-graph')).toHaveAttribute('data-point', p2);
  await page.click('[data-mode="attacks"]');
  await page.waitForTimeout(400);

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

  const y0 = await worldY(page);
  const mm = (await page.locator('#ex-minimap svg').boundingBox())!;
  await page.mouse.click(mm.x + mm.width / 2, mm.y + mm.height * 0.85);
  expect(await worldY(page)).toBeLessThan(y0);

  await page.click('[data-mode="conclusion"]');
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
  await page.waitForTimeout(400);
  const atSource = await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform);
  expect(atSource).not.toBe(atConclusion);
  await page.click('#idea-cancel');
  await expect(page.locator('#idea-current')).toHaveCount(0);
  await expect(page.locator('#conclusion-body [data-idea]').first()).toBeVisible();
  await expect(page.locator('.u.lit')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(await page.locator('.ex-world').evaluate((el) => getComputedStyle(el).transform)).toBe(atSource);

  await page.click('#explore-back');
  await expect(page).toHaveURL(runUrl + '?step=summary');
  await expect(page.locator('.site-head')).toBeVisible();
  await expect(page.locator('#open-explore')).toBeVisible();
  expect(errors).toEqual([]);
});

test('discussion points: a read-only graph in the 討論點 tab of step 4, the same graph in the explore page, and a clicked unit shows its box', async ({
  page,
}) => {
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

  await page.goto(runUrl + '?step=analysis&tab=points');
  await expect(page.locator('#results-tabs [data-tab="points"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#points-hint')).toContainText('每個討論點是一件被爭論的事');
  const n = await page.locator('#point-list [data-point-row]').count();
  expect(n).toBeGreaterThanOrEqual(2);
  await expect(page.locator('#points-count')).toHaveText(String(n));
  await expect(page.locator('[data-point-row="p1"]')).toHaveAttribute('aria-current', 'true');
  const size = await page.locator('#track-graph [data-point-unit]').count();
  expect(size).toBeGreaterThanOrEqual(2);
  await expect(page.locator('#track-graph .role')).toHaveCount(0);
  await expect(page.locator('#track-graph [data-point-unit]').first()).toHaveAttribute('data-layer', '0');
  await expect(page.locator('#track-graph [data-point-unit]').nth(1)).toHaveAttribute('data-layer', '1');
  await expect(page.locator('#point-tree, [data-depth]')).toHaveCount(0);
  expect(await page.locator('#track-graph').evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  {
    const reply = page.locator('#track-graph [data-point-unit]').nth(1);
    const parentId = (await page.locator('#track-graph [data-point-unit]').first().getAttribute('data-point-unit'))!;
    const spots = () =>
      page
        .locator('#track-graph [data-point-unit]')
        .evaluateAll((els) =>
          els.map((e) => [
            (e as HTMLElement).offsetLeft,
            (e as HTMLElement).offsetTop,
            (e as HTMLElement).offsetHeight,
          ]),
        );
    const before = await spots();
    const colH = async () => Math.round((await page.locator('.pt-list').boundingBox())!.height);
    const listH = await colH();
    expect(listH).toBe(page.viewportSize()!.height - 84); // 這一欄的高度固定：視窗扣掉頁首
    await expect(page.locator('#replied-units')).toHaveCount(0);
    await reply.hover({ position: { x: 20, y: 10 } });
    await page.waitForTimeout(200);
    await expect(page.locator('#replied-units')).toHaveCount(0);
    await reply.click({ position: { x: 20, y: 10 } });
    await expect(page.locator(`#replied-units [data-replied-unit="${parentId}"]`)).toBeVisible();
    await expect(page.locator('#replied-units .ru-h')).toHaveText('回應的是');
    await expect(page.locator('#point-list')).toBeHidden();
    await expect(page.locator('#replied-strip, .tg-ctx')).toHaveCount(0);
    expect(await spots()).toEqual(before);
    expect(await colH()).toBe(listH);
    const col = (await page.locator('.pt-list').boundingBox())!;
    expect(Math.round(col.width)).toBe(300);
    await page.mouse.move(0, 0);
    await expect(page.locator(`#replied-units [data-replied-unit="${parentId}"]`)).toBeVisible();
    await page.locator('#points-hint').click();
    await expect(page.locator('#replied-units')).toHaveCount(0);
    await expect(page.locator('#point-list')).toBeVisible();
  }
  {
    const was = page.viewportSize()!;
    await page.setViewportSize({ width: 1440, height: 900 });
    const frame = async () => {
      const b = (await page.locator('.rpanel').boundingBox())!;
      return [Math.round(b.x), Math.round(b.width)];
    };
    const points = await frame();
    expect(points).toEqual([136, 1168]);
    for (const t of ['stats', 'units']) {
      await page.click(`#results-tabs [data-tab="${t}"]`);
      expect(await frame()).toEqual(points);
    }
    for (const part of ['#step-analyze .step-head', '.site-head .wrap > *:first-child'])
      expect(Math.round((await page.locator(part).first().boundingBox())!.x)).toBe(136);
    expect(Math.round((await page.locator('#step-analyze .step-head').boundingBox())!.width)).toBe(1168);
    expect(Math.round((await page.locator('#results-tabs').boundingBox())!.x)).toBe(136);
    await page.click('#results-tabs [data-tab="points"]');
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
    await page.setViewportSize(was);
    await page.mouse.move(0, 0);
  }
  const stackOf = await page
    .locator('#track-graph [data-point-unit]')
    .evaluateAll((els) => els.map((e) => [e.getAttribute('data-point-unit'), e.getAttribute('data-stack-of')]));
  const stacks = [...new Set(stackOf.map(([, st]) => st))];
  expect(stacks[0]).toBe(stackOf[0][0]);
  expect(stacks.length).toBe(2);
  expect(stackOf.slice(1).every(([, st]) => st === stacks[1])).toBe(true);
  await expect(page.locator('#track-graph path.tg-hit')).toHaveCount(1);
  await expect(page.locator('#track-graph path.tg-hit')).toHaveAttribute('data-edge', `${stacks[1]}>${stacks[0]}`);
  await expect(page.locator('#track-graph .tg-stack')).toHaveCount(size > 2 ? 1 : 0);
  if (size > 2) {
    await expect(page.locator('#track-graph .tg-stack')).toHaveAttribute('data-stack', stacks[1]!);
    const back = (await page.locator('#track-graph .tg-stack').boundingBox())!;
    for (const k of [1, size - 1]) {
      const b = (await page.locator('#track-graph [data-point-unit]').nth(k).boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(back.y);
      expect(b.y + b.height).toBeLessThanOrEqual(back.y + back.height + 1);
    }
    const [one, two] = await Promise.all(
      [1, 2].map(async (k) => (await page.locator('#track-graph [data-point-unit]').nth(k).boundingBox())!),
    );
    expect(two.y).toBeGreaterThanOrEqual(one.y + one.height);
    expect(two.x).toBe(one.x);
  }
  const [upper, lower] = await Promise.all(
    [0, 1].map(async (k) => (await page.locator('#track-graph [data-point-unit]').nth(k).boundingBox())!),
  );
  expect(lower.y).toBeGreaterThanOrEqual(upper.y + upper.height);
  // 模擬的連線沒有句子，所以沒有標出來的句子
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(0);
  await page.locator('#track-graph path.tg-hit').first().dispatchEvent('pointerenter');
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(0);
  await page.locator('#track-graph path.tg-hit').first().dispatchEvent('click');
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(1);
  await expect(page.locator('#track-graph mark[data-answered-span]')).toHaveCount(0);
  await page.locator('#track-graph path.tg-hit').first().dispatchEvent('click');
  await expect(page.locator('#track-graph path.tg-line.on')).toHaveCount(0);
  const title = (await page.locator('#point-title').textContent())!;
  expect(title.length).toBeGreaterThan(0);
  const id = (await page.locator('#track-graph [data-point-unit]').last().getAttribute('data-point-unit'))!;
  await expect(
    page.locator(
      '#points-section input, #points-section [data-point-picker], #points-section [data-unlink], #points-section [data-restore], #point-loose',
    ),
  ).toHaveCount(0);
  await expect(page.locator(`#track-graph [data-point-unit="${id}"] button.ts`)).toBeVisible();
  const a = await analysis();
  expect(a.links.length).toBeGreaterThan(0);
  expect(a.points.length).toBe(n);
  for (const gone of ['roles', 'replies', 'hostActs', 'followUps', 'sections']) expect(gone in a).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('[data-point-row="p1"]');
  const list = (await page.locator('.pt-list').boundingBox())!;
  const detail = (await page.locator('#point-detail').boundingBox())!;
  expect(detail.y).toBeGreaterThanOrEqual(list.y + list.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.reload();
  await expect(page.locator('#results-tabs [data-tab="points"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#point-title')).toHaveText(title);

  await page.click('#results-tabs [data-tab="units"]');
  await expect(page.locator('#sentence-list td.act-cell')).toHaveCount(0);

  await page.goto(runUrl + '/explore');
  await expect(page.locator('[data-unit]').first()).toBeVisible();
  await expect(page.locator('[data-mode="chains"]')).toHaveText('討論點');
  await page.click('[data-mode="chains"]');
  await expect(page.locator('[data-chain-row]')).toHaveCount(n);
  await expect(page.locator('[data-chain-row="p1"]')).toContainText(title);
  await expect(page.locator('#chain-name')).toHaveText(title);
  await expect(page.locator('#ex-graph')).toHaveAttribute('data-point', 'p1');
  await expect(page.locator('#ex-graph [data-point-unit]')).toHaveCount(size);
  await expect(page.locator('[data-tree-row], #chain-count, #chain-prev, #chain-next, #chain-scope')).toHaveCount(0);
  await expect(
    page.locator('#explore select, [data-unlink], [data-restore], [data-point-picker], .edit-mark, #chain-body a'),
  ).toHaveCount(0);

  await page.click(`[data-locate="${id}"]`);
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await expect(page.locator(`.u[data-unit="${id}"]`)).toHaveClass(/focus/);
  await expect(page.locator('.u.chain').first()).toBeVisible();
  await page.locator(`.u[data-unit="${id}"]`).dispatchEvent('click');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'graph');
  await expect(page.locator('#ex-graph .tg-node.arrived')).toHaveAttribute('data-point-unit', id);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.click(`[data-locate="${id}"]`);
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await page.locator(`.u[data-unit="${id}"]`).dispatchEvent('click');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'graph');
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

async function runWithVideo(page: Page) {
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
  await expect(page.locator('#to-analysis')).toBeVisible({ timeout: 30000 });
  await page.click('#to-analysis');
  await page.click('#analyze');
  await expect(page.locator('#attack-details')).toBeVisible({ timeout: 30000 });
  return id as string;
}
const yt = (page: Page) =>
  page.evaluate(() => (window as unknown as { __yt: { time: number; seeks: number[]; playing: boolean } }).__yt);
const playing = (page: Page) => page.locator('#ex-article .u.playing');

test('the video tab: a double click plays from a unit in any tab, the playing unit is marked and followed, other tabs keep it playing, folding pauses it', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  const id = await runWithVideo(page);
  await page.goto(`${site.url}/runs/${id}/explore`);
  await expect(page.locator('[data-unit]').first()).toBeVisible();

  await expect(page.locator('#explore-panel [role="tab"]')).toHaveText(['發言組成', '討論點', '攻擊', '結論', '影片']);
  await expect(page.locator('[data-mode="composition"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#explore-video')).toBeHidden();
  await page.click('[data-mode="video"]');
  await expect(page.locator('#explore-video .fake-player')).toBeVisible();
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#video-time')).toHaveCount(0);
  await expect(playing(page)).toHaveCount(0);

  await expect(page.locator('#video-hint')).toHaveText('連點兩下句子開始播放影片');
  const unit = page.locator('[data-unit]').nth(6);
  const uid = await unit.getAttribute('data-unit');
  await unit.hover();
  await expect(page.locator('#unit-card-hint')).toHaveText('連點兩下從這句開始放影片');

  await unit.click();
  expect((await yt(page)).seeks).toHaveLength(0);
  await unit.dblclick();
  let s = await yt(page);
  expect(s.seeks).toHaveLength(1);
  expect(s.playing).toBe(true);
  await expect(playing(page)).toHaveAttribute('data-unit', uid!);
  await expect(page.locator('#minimap-playing')).toHaveCount(1);
  expect(await page.evaluate(() => String(window.getSelection()))).toBe('');

  const y0 = await worldY(page);
  await page.evaluate(() => ((window as unknown as { __yt: { time: number } }).__yt.time = 100000));
  const last = await page.locator('[data-unit]').last().getAttribute('data-unit');
  await expect(playing(page)).toHaveAttribute('data-unit', last!);
  await expect.poll(() => worldY(page)).not.toBe(y0);
  await page.waitForTimeout(400);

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
  await page.click('#follow');
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => worldY(page)).not.toBe(y1);

  await page.click('[data-mode="chains"]');
  await expect(page.locator('#explore-video')).toBeHidden();
  expect((await yt(page)).playing).toBe(true);
  await expect(page.locator('#ex-graph [data-point-unit]').first()).toBeVisible();
  await page.waitForTimeout(500);
  const n = (await yt(page)).seeks.length;
  const gbox = page.locator('#ex-graph [data-point-unit]').nth(1);
  const cid = (await gbox.getAttribute('data-point-unit'))!;
  await gbox.locator('[data-seek]').click();
  expect((await yt(page)).seeks).toHaveLength(n + 1);
  await expect(page.locator('#ex-graph .tg-node.playing')).toHaveAttribute('data-point-unit', cid);
  const gy = await worldY(page);
  await page.waitForTimeout(400);
  expect(await worldY(page)).toBe(gy);
  await gbox.locator('[data-locate]').click();
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await page.waitForTimeout(500);
  const other = (await page.locator('#ex-graph [data-point-unit]').first().getAttribute('data-point-unit'))!;
  await page.locator(`.u[data-unit="${other}"]`).dblclick();
  expect((await yt(page)).seeks).toHaveLength(n + 2);
  await expect(playing(page)).toHaveAttribute('data-unit', other);
  await page.waitForTimeout(500);
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'article');
  await page.click('[data-mode="video"]');
  await expect(page.locator('#follow')).toHaveAttribute('aria-pressed', 'true');

  await page.click('#panel-fold');
  await expect(page.locator('#explore-video')).toBeHidden();
  expect((await yt(page)).playing).toBe(false);
  await page.click('#panel-fold');
  await expect(page.locator('#explore-video .fake-player')).toBeVisible();
  expect((await yt(page)).playing).toBe(false);
  expect(errors).toEqual([]);
});

test('the explore page without a video has no video area; when the player script fails the plain embed shows and says it does not follow', async ({
  page,
}) => {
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
  await page.locator('[data-unit]').nth(3).dblclick();
  await expect(page.locator('#ex-article .u.playing')).toHaveCount(0);
  await page.locator('[data-unit]').nth(5).hover();
  await expect(page.locator('#unit-card')).toBeVisible();
  await expect(page.locator('#unit-card-hint')).toHaveCount(0);

  const id = await runWithVideo(page);
  await page.unroute('https://www.youtube.com/iframe_api');
  await page.route('https://www.youtube.com/iframe_api', (r) => r.abort());
  await page.route('https://www.youtube.com/embed/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<p>embed</p>' }),
  );
  await page.goto(`${site.url}/runs/${id}/explore`);
  await page.click('[data-mode="video"]');
  await expect(page.locator('#explore-video iframe')).toBeVisible();
  await expect(page.locator('#video-no-sync')).toContainText('影片無法跟著文字同步');
  await expect(page.locator('#follow')).toHaveCount(0);
});

async function visibleUnit(page: Page, candidate: boolean) {
  const pick = await page
    .locator(candidate ? '[data-unit]:not([data-fn=""])' : '[data-unit][data-fn=""]')
    .evaluateAll((els) => {
      const panel = document.getElementById('explore-panel')!.getBoundingClientRect();
      for (const e of els) {
        const r = e.getClientRects()[0];
        if (r && r.left > panel.right + 20 && r.top > 120 && r.bottom < window.innerHeight - 200 && r.width > 40)
          return { id: (e as HTMLElement).dataset.unit!, x: r.left + 12, y: r.top + r.height / 2 };
      }
      return null;
    });
  expect(pick).not.toBeNull();
  return pick!;
}

test('the unit card: a 1-second rest on a candidate unit shows its category and topic with confidences; the changes of the user; no card for short hovers, the moderator, keyboard focus; leaving and dragging close it', async ({
  page,
}) => {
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
  await expect(page.locator('[data-unit][title]')).toHaveCount(0);
  const card = page.locator('#unit-card');
  const u = await visibleUnit(page, true);

  await page.mouse.move(u.x, u.y);
  await page.waitForTimeout(200);
  await page.mouse.move(5, 300);
  await page.waitForTimeout(1000);
  await expect(card).toHaveCount(0);

  await page.mouse.move(u.x, u.y);
  await page.waitForTimeout(250);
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
  expect(Math.abs(cb.x - (u.x - 12))).toBeLessThan(2);
  expect(cb.y).toBeGreaterThan(u.y);

  await page.mouse.move(5, 300);
  await expect(card).toHaveCount(0);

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

  const m = await visibleUnit(page, false);
  await page.mouse.move(m.x, m.y);
  await page.waitForTimeout(1300);
  await expect(card).toHaveCount(0);
  await page.mouse.move(5, 300);

  const k = await visibleUnit(page, true);
  await page.locator(`[data-unit="${k.id}"]`).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
  await page.waitForTimeout(1300);
  await expect(card).toHaveCount(0);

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
  const k2 = await page.locator(`[data-unit="${k.id}"]`).evaluate((el) => {
    const r = el.getClientRects()[0];
    return { x: r.left + 12, y: r.top + r.height / 2 };
  });
  await page.mouse.move(k2.x, k2.y);
  await expect(card).toBeVisible({ timeout: 1500 });
  await expect(card.locator('[data-field="function"] .uc-v')).toHaveAttribute('data-value', other);
  await expect(card.locator('[data-model="function"]')).toContainText(`使用者改過，模型：`);
  await expect(card.locator('[data-model="function"]')).toContainText(conf);
  expect(errors).toEqual([]);
});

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
async function longestChain(page: Page) {
  const sizes = (await page.locator('[data-chain-row] .cl-size').allTextContents()).map((t) =>
    Number(t.replace(/\D/g, '')),
  );
  return sizes.indexOf(Math.max(...sizes));
}

test('on a phone: the panel is a bottom sheet that folds to a peek, the top bar stays on one line, and the graph of a point stays readable', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await analyzedExplore(page);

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
  await expect(page.locator('#ex-minimap')).toHaveCount(0);
  const col = (await page.locator('#ex-article').boundingBox())!;
  expect(col.x).toBeGreaterThanOrEqual(0);
  expect(col.x + col.width).toBeLessThanOrEqual(390);
  expect(await zoomPct(page)).toBeGreaterThanOrEqual(65);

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
  expect(await page.locator(`[data-unit="${under![1]}"]`).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    'solid',
  );

  await page.click('[data-mode="chains"]');
  const pick = await longestChain(page);
  const row = page.locator('[data-chain-row]').nth(pick);
  const root = (await row.getAttribute('data-chain-row'))!;
  await row.click();
  await expect(page.locator('#ex-graph')).toHaveAttribute('data-point', root);
  await page.waitForTimeout(600);
  expect(await zoomPct(page)).toBeGreaterThanOrEqual(65);
  const top = (await sheet.boundingBox())!.y;
  const fb = (await page.locator('#ex-graph [data-point-unit]').first().boundingBox())!;
  expect(fb.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  expect(fb.y).toBeLessThan(top);
  expect(fb.x).toBeGreaterThanOrEqual(0);
  expect(fb.x + fb.width).toBeLessThanOrEqual(390);
  await expect(page.locator('#ex-article')).toBeHidden();
  const last = (await page.locator('#ex-graph [data-point-unit]').first().getAttribute('data-point-unit'))!;
  await page.locator(`[data-locate="${last}"]`).click();
  await page.waitForTimeout(600);
  expect(await zoomPct(page)).toBeGreaterThanOrEqual(65);
  const lb = (await page.locator(`[data-unit="${last}"]`).boundingBox())!;
  expect(lb.y + lb.height / 2).toBeLessThan(top);
  expect(lb.y).toBeGreaterThan(bar.y + bar.height - 1);
  await page.click('#panel-fold');
  await expect(page.locator('#chain-name')).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a wide screen: the column clears the mini-map, the graph of a point starts in view at a readable zoom, the line card stays in the window, and only keyboard focus shows a ring', async ({
  page,
}) => {
  const errors = consoleErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await analyzedExplore(page);

  expect(await zoomPct(page)).toBe(100);
  const col = (await page.locator('#ex-article').boundingBox())!;
  const map = (await page.locator('#ex-minimap').boundingBox())!;
  const panel = (await page.locator('#explore-panel').boundingBox())!;
  expect(col.x + col.width).toBeLessThanOrEqual(map.x - 16);
  expect(col.x).toBeGreaterThanOrEqual(panel.x + panel.width + 16);

  const ids = await page.locator('[data-unit]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.unit!));
  await page.locator(`[data-unit="${ids[2]}"]`).focus();
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement!);
    return { id: (document.activeElement as HTMLElement).dataset.unit, style: cs.outlineStyle, width: cs.outlineWidth };
  });
  expect(ring).toEqual({ id: ids[3], style: 'solid', width: '2px' });
  const ub = (await page.locator(`[data-unit="${ids[3]}"]`).boundingBox())!;
  expect(ub.y).toBeGreaterThan(0);
  expect(ub.y + ub.height).toBeLessThan(900);
  await page.locator(`[data-unit="${ids[4]}"]`).click();
  expect(await page.locator(`[data-unit="${ids[4]}"]`).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    'none',
  );

  await page.setViewportSize({ width: 1440, height: 520 });
  await page.waitForTimeout(300);
  await page.click('[data-mode="chains"]');
  const pick = await longestChain(page);
  await page.locator('[data-chain-row]').nth(pick).click();
  await page.waitForTimeout(600);
  const k = await zoomPct(page);
  expect(k).toBeGreaterThanOrEqual(65);
  expect(k).toBeLessThanOrEqual(100);
  const stage = (await page.locator('.ex-stage').boundingBox())!;
  const rb = (await page.locator('#ex-graph [data-point-unit]').first().boundingBox())!;
  expect(rb.y).toBeGreaterThanOrEqual(stage.y - 1);
  expect(rb.y).toBeLessThan(stage.y + stage.height);
  expect(rb.x).toBeGreaterThanOrEqual(panel.x + panel.width);
  expect(rb.x + rb.width).toBeLessThanOrEqual(stage.x + stage.width);
  for (let i = 0; i < 12; i++) await page.click('#zoom-out');
  await page.waitForTimeout(300);
  await expect(page.locator('#ex-article')).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  await page.click('[data-mode="attacks"]');
  const cells = await page.locator('#explore-panel [data-cell]').count();
  search: for (let ci = 0; ci < cells; ci++) {
    const cell = page.locator('#explore-panel [data-cell]').nth(ci);
    const total = Number(await cell.textContent());
    if (!total) continue;
    await cell.click();
    for (let i = 0; i < total; i++) {
      await expect(page.locator('#attack-count')).toHaveText(`${i + 1} / ${total}`);
      if (await page.locator('path.hit').count()) break search;
      if (i < total - 1) await page.click('#attack-next');
    }
    await page.click('#attack-back');
  }
  await expect(page.locator('path.hit').first()).toBeAttached();
  await page.waitForTimeout(500);
  let m = await midOf(page, 0);
  await page.mouse.move(1000, 450);
  await page.mouse.wheel(0, m.y - (900 - 40));
  await page.waitForTimeout(300);
  m = await midOf(page, 0);
  await page.mouse.move(m.x, m.y);
  const card = page.locator('#edge-card');
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS('visibility', 'visible');
  await expect(card.locator('.ec-arrow')).toHaveText('↓ 回應');
  await expect(card.locator('.chip, .vd-chip, .vd-ico')).toHaveCount(0);
  const cb = (await card.boundingBox())!;
  expect(cb.y).toBeGreaterThanOrEqual(0);
  expect(cb.y + cb.height).toBeLessThanOrEqual(900);
  expect(cb.x + cb.width).toBeLessThanOrEqual(1440);
  expect(cb.y + cb.height).toBeLessThan(m.y);
  expect(errors).toEqual([]);
});

test('on a touch screen: a double tap on a unit plays the video from it once; one tap does not', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = consoleErrors(page);
  await stubYouTube(page);
  const id = await runWithVideo(page);
  await page.goto(`${site.url}/runs/${id}/explore`);
  const unit = page.locator('#ex-article [data-unit]').first();
  await expect(unit).toBeVisible();
  await page.waitForFunction(() => Boolean((window as unknown as { __yt?: unknown }).__yt));
  const b = (await unit.boundingBox())!;
  const at = { x: b.x + Math.min(20, b.width / 2), y: b.y + b.height / 2 };
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(500); // 兩次點得太開：不算連點兩下
  await page.touchscreen.tap(at.x, at.y);
  expect((await yt(page)).seeks).toHaveLength(0);
  await page.waitForTimeout(500);
  await page.touchscreen.tap(at.x, at.y);
  await page.touchscreen.tap(at.x, at.y);
  await expect.poll(async () => (await yt(page)).seeks.length).toBe(1);
  await page.waitForTimeout(700);
  expect((await yt(page)).seeks).toHaveLength(1); // 瀏覽器自己的 dblclick 不會再播一次
  expect(errors).toEqual([]);
  await ctx.close();
});

test('on a touch screen: a tap on a box of the graph shows the replied-to units in the sheet until a tap on empty canvas; a folded sheet stays folded', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = consoleErrors(page);
  await stubYouTube(page);
  await analyzedExplore(page);
  await page.click('[data-mode="chains"]');
  await expect(page.locator('#explore')).toHaveAttribute('data-section', 'graph');
  await page.waitForTimeout(700);
  const sheet = page.locator('#explore-panel');
  const box = page.locator('#ex-graph [data-point-unit]:not([data-layer="0"])').first();
  const id = (await box.getAttribute('data-point-unit'))!;
  const tapBox = async () => {
    const t = (await box.locator('.tg-text').boundingBox())!;
    expect(t.y + 8).toBeLessThan((await sheet.boundingBox())!.y);
    await page.touchscreen.tap(t.x + t.width / 2, t.y + 8);
  };
  await tapBox();
  await expect(page.locator(`#ex-graph [data-point-unit="${id}"]`)).toHaveClass(/picked/);
  await expect(sheet.locator('#replied-units .ru-h')).toHaveText('回應的是');
  await expect(sheet.locator('#chain-list')).toBeHidden();
  await page.waitForTimeout(500);
  await expect(sheet.locator('#replied-units')).toBeVisible();
  await expect(page.locator('#ex-graph .tg-node.dim').first()).toBeAttached();
  await tapBox();
  await expect(sheet.locator('#replied-units')).toHaveCount(0);
  await expect(sheet.locator('#chain-list')).toBeVisible();
  await tapBox();
  await expect(sheet.locator('#replied-units')).toBeVisible();
  const stage = (await page.locator('.ex-stage').boundingBox())!;
  await page.touchscreen.tap(stage.x + 4, stage.y + 4);
  await expect(sheet.locator('#replied-units')).toHaveCount(0);
  await expect(page.locator('#ex-graph .tg-node.picked')).toHaveCount(0);
  await page.locator('#panel-fold').tap();
  await expect(page.locator('#panel-fold')).toHaveAttribute('aria-expanded', 'false');
  await tapBox();
  await expect(page.locator(`#ex-graph [data-point-unit="${id}"]`)).toHaveClass(/picked/);
  await expect(page.locator('#panel-fold')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#chain-body')).toHaveCount(0);
  await page.locator('#panel-fold').tap();
  await expect(sheet.locator('#replied-units')).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});
