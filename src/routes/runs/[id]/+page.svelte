<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { app } from '#lib/client/app.svelte.ts';
  import { parseStep, parseTab } from '#lib/client/util.ts';

  let { data } = $props();
  // 網址換成另一筆（或重新載入）就打開那一筆
  $effect(() => {
    const { id, full } = data;
    untrack(() => app.openRun(id, full));
  });
  // 網址的 ?step=（沒有或不認得就是 null：看第一個還沒做完的步驟）
  $effect(() => {
    app.stepPick = parseStep(page.url.searchParams.get('step'));
    app.resultsTab = parseTab(page.url.searchParams.get('tab'));
  });
</script>
