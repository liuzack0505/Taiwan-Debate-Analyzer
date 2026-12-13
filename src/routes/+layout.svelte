<script lang="ts">
  import '#lib/web/app.css';
  import { onMount } from 'svelte';
  import { app } from '#lib/web/app.svelte.ts';
  import { provideApp } from '#lib/web/context.ts';
  import SiteHeader from '#lib/web/SiteHeader.svelte';
  import Workspace from '#lib/web/workspace/frame/Workspace.svelte';
  provideApp(app);

  let { children } = $props();
  onMount(() => void app.init());
</script>

{#if app.view === 'explore'}
  {@render children()}
{:else}
  <SiteHeader />

  <!-- 工作區放在版面裡：換網址（/new ↔ /runs/<id>）時播放器和狀態不會被重建 -->
  <main class="wrap">
    {@render children()}
    <Workspace />
  </main>
{/if}
