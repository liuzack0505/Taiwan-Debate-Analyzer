<script lang="ts">
  import '#lib/styles/app.css';
  import { onMount } from 'svelte';
  import { app } from '#lib/client/app.svelte.ts';
  import SiteHeader from '#lib/components/SiteHeader.svelte';
  import Workspace from '#lib/components/Workspace.svelte';

  let { children } = $props();
  onMount(() => void app.init());
</script>

<SiteHeader />

<!-- 工作區放在版面裡：換網址（/new ↔ /runs/<id>）時播放器和狀態不會被重建；各頁只決定打開哪一筆 -->
<main class="wrap">
  {@render children()}
  <Workspace />
</main>
