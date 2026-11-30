<script lang="ts">
  import { untrack } from 'svelte';
  import { getApp } from '#lib/web/context.ts';
  import ExplorePage from '#lib/web/explore/components/ExplorePage.svelte';
  const app = getApp();

  let { data } = $props();
  // 在探索頁打開這一筆（不顯示頁首和步驟）
  $effect(() => {
    const { id, full } = data;
    untrack(() => app.openRun(id, full, { view: 'explore' }));
  });
  let done = $derived(data.full.run?.stages?.analysis?.status === 'done' && Boolean(data.full.analysis));
</script>

<svelte:head><title>探索 · {data.full.run?.source?.title || 'Debate Analyzer'}</title></svelte:head>

{#if done}
  <ExplorePage analysis={app.analysis} title={data.full.run?.source?.title ?? ''} backHref="/runs/{data.id}?step=summary" backLabel="回到政見摘要" />
{:else}
  <div class="explore-empty" id="explore-not-done">
    <p>這筆的分析還沒做完，沒有可以探索的內容。</p>
    <a class="btn" href="/runs/{data.id}">回到這筆分析</a>
  </div>
{/if}

<style>
  .explore-empty { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; font-size: 17px; color: var(--muted); }
</style>
