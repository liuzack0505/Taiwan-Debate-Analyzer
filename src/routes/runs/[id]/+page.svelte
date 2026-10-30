<script lang="ts">
  import { untrack } from 'svelte';
  import { app } from '#lib/client/app.svelte.ts';

  let { data } = $props();
  // 網址換成另一筆（或重新載入）就打開那一筆
  $effect(() => {
    const { id, full } = data;
    untrack(() => app.openRun(id, full));
  });
</script>
