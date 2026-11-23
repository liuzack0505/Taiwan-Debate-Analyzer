<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import { chainRows, chainTree, edgeDetail, type ChainVerdict } from '../shared/explore.ts';
  import { ANSWERED_OPTIONS } from '../shared/label-edits.ts';
  import { VERDICT_ICONS } from '../shared/labels.ts';
  import type { Sentence } from '../shared/types.ts';
  import TrackGraph from './TrackGraph.svelte';
  import VerdictChip from './VerdictChip.svelte';
  import VerdictLegend from './VerdictLegend.svelte';

  // 第 4 步的「討論點」分頁：左邊是全部討論線的清單，右邊是選了的那一條：標題，和它的圖（TrackGraph）：
  // 一個方塊是一個單位（講者、時間、全文），一條線是一個回應；滑鼠移到線上，被回應的那幾句在上面的方塊裡標出來。
  // 連線是唯讀的（線、討論線、標題都不能改）；只有回答判斷是選單，改過的標「已修改」。資料和修正都在 app
  let picked = $state('');
  // 從別條線的「回頭提」按鈕跳過來時，要標出來的單位
  let focus = $state<string | null>(null);
  // 換討論點時，圖的開頭如果已經捲出畫面上面：捲回這個討論點的開頭
  let detail = $state<HTMLElement | null>(null);
  const pick = (id: string) => {
    picked = id;
    focus = null;
    requestAnimationFrame(() => detail && window.scrollY > 0 && detail.getBoundingClientRect().top < 60 && detail.scrollIntoView({ block: 'start' }));
  };
  let titleOf = $derived(new Map(app.pointChains.map((c) => [c.id, c.title])));

  let byId = $derived(new Map(app.sentences.map((s) => [s.id, s])));
  let chains = $derived(app.pointChains);
  let rows = $derived(new Map(chains.map((c) => [c.id, chainRows([c], byId, app.judgmentKeys, app.judgmentOf)[0]])));
  let current = $derived(chains.some((c) => c.id === picked) ? picked : (chains[0]?.id ?? ''));
  let at = $derived(chains.findIndex((c) => c.id === current));
  let chain = $derived(at >= 0 ? chains[at] : null);
  let tree = $derived(chain ? chainTree(chain, byId, { roles: app.exchanges, judgmentKeys: app.judgmentKeys, judgmentOf: app.judgmentOf, reactionOf: app.reactionOf }) : []);
  let anyVerdict = $derived([...rows.values()].some((r) => r?.verdicts.length));

  const detailOf = (c: Sentence, p: Sentence) => edgeDetail(c, p, { roles: app.exchanges, judgmentOf: app.judgmentOf, reactionOf: app.reactionOf });
  const nameOf = (id: string) => {
    const w = app.who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
  const counts = (vs: ChainVerdict[]) => ANSWERED_OPTIONS.map((a) => [a, vs.filter((v) => v.answered === a).length] as const).filter(([, n]) => n > 0);
  const summaryLabel = (vs: ChainVerdict[]) => counts(vs).map(([a, n]) => `${app.L('answered', a)} ${n}`).join('、');
</script>

{#snippet summary(vs: ChainVerdict[])}
  <span class="vd-sum" aria-label="回答判斷：{summaryLabel(vs)}">
    {#each counts(vs) as [a, n] (a)}<span class="vd-n" aria-hidden="true"><i class="vd-ico" data-answered={a}>{VERDICT_ICONS[a]}</i>{n}</span>{/each}
  </span>
{/snippet}

<section class="sec pt-sec" id="points-section" aria-labelledby="h-points">
  <h2 id="h-points">討論點</h2>
  {#if !app.points}
    <div class="notice" id="points-none">
      <p>這份分析還沒有整理討論點。按「只重做交鋒分析」就會整理（分類和你的修正都會留著）。</p>
      <button class="btn small" type="button" id="points-redo" disabled={app.analyzing} onclick={() => app.startAnalysis('exchanges')}>只重做交鋒分析</button>
    </div>
  {:else}
    <p class="pt-hint" id="points-hint">每個討論點是一件被爭論的事：誰提出來、對方怎麼回、後來怎麼追問。一個方塊是一段話，一條線是一個回應；把滑鼠移到線上，被回應的那幾句會標出來。</p>
    {#if anyVerdict}<VerdictLegend L={app.L} />{/if}
    {#if !chains.length}
      <p class="pt-empty" id="points-empty">這場沒有找到交鋒（沒有人提問或攻擊對方而得到回應）。</p>
    {:else}
      <div class="pt">
        <nav class="pt-list" aria-label="全部討論點">
          <ol id="point-list">
            {#each chains as p, i (p.id)}
              {@const r = rows.get(p.id)}
              <li>
                <button type="button" class="pl-row" data-point-row={p.id} aria-current={current === p.id ? 'true' : undefined} aria-label="第 {i + 1} 個討論點：{p.title}，{p.ids.length} 段{r?.verdicts.length ? `，${summaryLabel(r.verdicts)}` : ''}" onclick={() => pick(p.id)}>
                  <span class="n">{i + 1}</span>
                  <span class="tx">{p.title}</span>
                  {#if r?.verdicts.length}{@render summary(r.verdicts)}{/if}
                  <span class="size">{p.ids.length} 段</span>
                </button>
              </li>
            {/each}
          </ol>
        </nav>

        <div class="pt-detail" id="point-detail" data-point={current} bind:this={detail}>
          {#if chain}
            <div class="pt-head">
              <span class="num" aria-hidden="true">{at + 1}</span>
              <h3 class="pt-title" id="point-title">{chain.title}</h3>
              <span class="size">{chain.ids.length} 段</span>
            </div>
            {#key chain.id}
              <TrackGraph {chain} {byId} rows={tree} who={app.who} L={app.L} {detailOf} onSeek={(t) => app.seek(t)} refTitle={(id) => titleOf.get(id) ?? ''} onJump={(point, unit) => ((picked = point), (focus = unit))} {focus}>
                {#snippet foot(r)}
                  {#each r.verdicts as v (v.key)}
                    <VerdictChip {v} name={nameOf(v.cand)} L={app.L} onVerdict={(key, answered) => app.setJudgment(key, { answered })} model={app.judgments.get(v.key)?.answered ?? null} changed={app.edits.get(v.key)?.answered !== undefined} />
                  {/each}
                {/snippet}
              </TrackGraph>
            {/key}
          {/if}
        </div>
      </div>
    {/if}
  {/if}
</section>

<style>
  /* 圖比頁面的欄寬：這個分頁用整個視窗的寬度 */
  .pt-sec { --ptw: min(calc(100vw - 48px), 1800px); width: var(--ptw); margin-inline: calc((100% - var(--ptw)) / 2); }
  .pt-hint { margin: 14px 0 0; color: var(--muted); font-size: var(--fs-m); }
  .pt { margin-top: 20px; display: grid; grid-template-columns: minmax(200px, 260px) minmax(0, 1fr); gap: 24px; align-items: start; }
  .pt-list { position: sticky; top: 68px; max-height: calc(100vh - 84px); overflow-y: auto; padding: 8px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .pt-list ol { list-style: none; margin: 0; padding: 0; }
  .pl-row { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border: 0; border-radius: 12px; background: transparent; color: var(--ink); font-size: var(--fs-s); text-align: left; cursor: pointer; }
  .pl-row:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .pl-row[aria-current='true'] { background: var(--accent-tint); font-weight: 600; }
  .pl-row .n { flex: none; min-width: 20px; color: var(--muted); font-size: var(--fs-xs); font-weight: 400; text-align: right; font-variant-numeric: tabular-nums; }
  .pl-row .tx { flex: 1 1 auto; min-width: 0; }
  .size { flex: none; color: var(--muted); font-size: var(--fs-xs); font-weight: 400; white-space: nowrap; }
  .vd-sum { flex: none; display: inline-flex; gap: 6px; font-size: var(--fs-2xs); font-weight: 400; font-variant-numeric: tabular-nums; }
  .vd-n { display: inline-flex; align-items: baseline; gap: 2px; }

  .pt-detail { min-width: 0; scroll-margin-top: 68px; padding: 20px 24px 24px; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .pt-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pt-head .num { flex: none; min-width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--accent-tint); font-size: var(--fs-xs); font-weight: 600; font-variant-numeric: tabular-nums; }
  .pt-title { flex: 1 1 200px; min-width: 0; margin: 0; font-size: 20px; font-weight: 600; }
  .pt-empty { margin: 16px 0 0; color: var(--muted); font-size: var(--fs-m); }
  @media (max-width: 760px) {
    .pt { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .pt-list { position: static; max-height: 260px; }
    .pt-detail { padding: 16px; }
  }
</style>
