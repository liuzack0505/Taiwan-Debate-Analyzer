<script lang="ts">
  import type { Bundle } from '#lib/shared/publish.ts';
  import Exchanges from '#lib/components/Exchanges.svelte';
  import PolicySummary from '#lib/components/PolicySummary.svelte';
  import Stats from '#lib/components/Stats.svelte';
  import { href } from '../lib/paths.ts';
  import { toView } from '../lib/adapt.ts';

  // 公開的統計頁：返回連結、標題和候選人、「探索」按鈕、政見摘要、發言組成、攻擊誰（點格子看攻擊和回應）、交鋒。
  // 用的都是本機網站的元件，全部唯讀：沒有影片（時間只是文字）、沒有下載、信心數字，也沒有任何開始工作或修改資料的控制項。
  // 逐字稿、影片和回應鏈在探索頁（/a/<id>/explore）。bundle 是 null 代表找不到這筆
  let { bundle, publishedAt = null }: { bundle: Bundle | null; publishedAt?: string | null } = $props();
  let view = $derived(bundle ? toView(bundle) : null);
  const day = (t: string) => `${new Date(t).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }).replaceAll('-', '/')} 發布`;
  // 有交鋒才顯示交鋒的統計（沒有分析過，或一個交鋒都沒有，就不顯示空的區塊）
  let hasLinks = $derived(Boolean(view?.hasExchanges && view.exchanges.tracks().length));
</script>

<svelte:head><title>{bundle ? `${bundle.title} · Debate Analyzer` : '找不到這筆分析 · Debate Analyzer'}</title></svelte:head>

<div class="wrap public-analysis">
  <a class="back" href={href('/')}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 3L5 7l4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>所有分析</a>

  {#if !bundle || !view}
    <p class="status error" id="not-found" role="alert" style="margin-top: 32px">找不到這筆分析。<a href={href('/')}>回到所有分析</a></p>
  {:else}
    <header class="pa-head">
      {#if publishedAt}<p class="crumb" id="published">{day(publishedAt)}</p>{/if}
      <h1>{bundle.title}</h1>
      <div class="pchips">
        {#each view.cands as c (c.id)}<span class="pchip"><span class="b" style="--c:{c.color}">{c.short}</span>{c.name || c.label}</span>{/each}
      </div>
      <div class="pa-actions"><a class="btn primary" id="open-explore" href={href(`/a/${bundle.id}/explore/`)}>探索</a></div>
    </header>

    {#if view.summary}<PolicySummary summary={view.summary} cands={view.cands} sentences={view.sentences} editable={false} />{/if}
    <Stats sentences={view.sentences} labels={view.labels} eff={view.eff} repliesTo={view.exchanges.repliesTo} cands={view.cands} who={view.who} L={view.L} sections={view.sections} intro="每位候選人的發言，分成自我宣揚、攻擊、防禦和其他。" />
    {#if hasLinks}
      <Exchanges units={view.sentences} judgmentKeys={view.judgmentKeys} judgmentOf={view.judgmentOf} sections={view.sections} cands={view.cands} L={view.L} analyzed />
    {/if}
  {/if}
</div>
