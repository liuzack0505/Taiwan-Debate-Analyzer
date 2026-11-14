<script lang="ts">
  import '#lib/styles/app.css';
  import { page } from '$app/state';
  import { href } from '../lib/paths.ts';

  let { children } = $props();
  // 探索頁是全螢幕的畫布：沒有頁首
  let full = $derived(Boolean(page.route.id?.endsWith('/explore')));
</script>

{#if full}
  {@render children()}
{:else}
  <header class="site-head">
    <div class="wrap head-row">
      <a class="brand" href={href("/")}>Debate Analyzer</a>
    </div>
  </header>
  <main>{@render children()}</main>
{/if}
