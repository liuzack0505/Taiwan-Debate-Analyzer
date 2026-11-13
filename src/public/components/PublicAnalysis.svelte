<script lang="ts">
  import type { Bundle } from '#lib/shared/publish.ts';
  import Exchanges from '#lib/components/Exchanges.svelte';
  import Stats from '#lib/components/Stats.svelte';
  import { href } from '../lib/paths.ts';
  import { toView } from '../lib/adapt.ts';
  import PublicSummary from './PublicSummary.svelte';
  import SentenceStage from './SentenceStage.svelte';

  // 公開的分析頁：返回連結、標題和候選人、政見摘要、發言組成、攻擊誰（點格子看攻擊和回應）、逐句分類（影片和提詞機）。
  // 全部唯讀；沒有下載、信心數字、低信心提示，也沒有任何修改資料的控制項。bundle 是 null 代表找不到這筆
  let { bundle, publishedAt = null }: { bundle: Bundle | null; publishedAt?: string | null } = $props();
  let view = $derived(bundle ? toView(bundle) : null);
  let starts = $derived(new Map((bundle?.sentences ?? []).map((s) => [s.id, s.start])));
  let stage = $state<SentenceStage>();
  const day = (t: string) => `${new Date(t).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }).replaceAll('-', '/')} 發布`;
  const play = (t: number) => stage?.playAt(t);
  // 有回應鏈才顯示交鋒（沒有段落、沒有互相回應的發言都不顯示空的區塊）
  let hasChains = $derived(Boolean(view?.hasExchanges && view.sentences.some((s) => view!.chainOf(s.id))));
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
    </header>

    <PublicSummary summary={bundle.summary} cands={view.cands} {starts} onSeek={play} />
    <Stats sentences={view.sentences} labels={view.labels} eff={view.eff} parentOf={view.parentOf} cands={view.cands} who={view.who} L={view.L} sections={view.sections} onSeek={play} intro="每位候選人的發言，分成自我宣揚、攻擊、防禦和其他。" />
    {#if hasChains}
      <Exchanges units={view.sentences} judgmentKeys={view.judgmentKeys} judgmentOf={view.judgmentOf} sections={view.sections} cands={view.cands} L={view.L} analyzed />
    {/if}
    <SentenceStage bind:this={stage} {view} videoId={bundle.videoId} />
  {/if}
</div>
