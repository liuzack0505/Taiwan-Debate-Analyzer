<script lang="ts">
  import '#lib/styles/app.css';
  import { onMount } from 'svelte';
  import { app } from '#lib/client/app.svelte.ts';
  import { provideApp } from '#lib/client/context.ts';
  import SiteHeader from '#lib/components/SiteHeader.svelte';
  import Workspace from '#lib/components/Workspace.svelte';
  provideApp(app); // 下面的元件用 getApp() 拿到這一個

  let { children } = $props();
  onMount(() => void app.init());
</script>

<!-- 探索頁是全螢幕的畫布：沒有頁首，也不放工作區 -->
{#if app.view === 'explore'}
  {@render children()}
{:else}
  <SiteHeader />

  <!-- 工作區放在版面裡：換網址（/new ↔ /runs/<id>）時播放器和狀態不會被重建；各頁只決定打開哪一筆 -->
  <main class="wrap">
    {@render children()}
    <Workspace />
  </main>
{/if}
