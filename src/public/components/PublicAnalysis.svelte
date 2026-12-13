<script lang="ts">
  import type { Bundle } from '#lib/rule/publish.ts';
  import PolicySummary from '#lib/web/shared/components/PolicySummary.svelte';
  import Stats from '#lib/web/shared/components/Stats.svelte';
  import { href } from '../lib/paths.ts';
  import { bundleView } from '../lib/adapt.ts';

  let {
    bundle,
    publishedAt = null,
    home = null,
  }: { bundle: Bundle | null; publishedAt?: string | null; home?: { id: string; name: string } | null } = $props();
  let view = $derived(bundle ? bundleView(bundle) : null);
  const day = (t: string) =>
    `${new Date(t).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }).replaceAll('-', '/')} 發布`;
</script>

<svelte:head><title>{bundle ? `${bundle.title} · Debate Analyzer` : '找不到這筆分析 · Debate Analyzer'}</title></svelte:head>

<div class="wrap public-analysis">
  <a class="back" id="back-home" href={home ? `${href('/')}?collection=${encodeURIComponent(home.id)}` : href('/')}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 3L5 7l4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>{home?.name ?? '所有分析'}</a>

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

    {#if view.summary}<PolicySummary analysis={view} editable={false} />{/if}
    <Stats analysis={view} intro="每位候選人的發言，分成自我宣揚、攻擊、防禦和其他。" />
  {/if}
</div>
