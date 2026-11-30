<script lang="ts">
  import ExplorePage from '#lib/web/explore/components/ExplorePage.svelte';
  import type { Bundle } from '#lib/rule/publish.ts';
  import { bundleView } from '../lib/adapt.ts';
  import { href } from '../lib/paths.ts';

  // 公開的探索頁：和本機網站同一個探索頁元件，資料從資料包來、唯讀（沒有任何修改的控制項）。bundle 是 null 代表找不到這筆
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
