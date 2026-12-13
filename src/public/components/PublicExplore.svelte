<script lang="ts">
  import ExplorePage from '#lib/web/explore/components/ExplorePage.svelte';
  import type { Bundle } from '#lib/rule/publish.ts';
  import { bundleView } from '../lib/adapt.ts';
  import { href } from '../lib/paths.ts';

  let { id, bundle }: { id: string; bundle: Bundle | null } = $props();
  let view = $derived(bundle ? bundleView(bundle) : null);
</script>

<svelte:head><title>{bundle ? `探索 · ${bundle.title} · Debate Analyzer` : '找不到這筆分析 · Debate Analyzer'}</title></svelte:head>

{#if bundle && view}
  <ExplorePage analysis={view} title={bundle.title} backHref={href(`/a/${id}/`)} backLabel="回到統計" />
{:else}
  <div class="public-explore-none">
    <p class="status error" id="not-found" role="alert">找不到這筆分析。</p>
    <a class="btn" href={href('/')}>回到所有分析</a>
  </div>
{/if}
