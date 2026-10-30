<script lang="ts">
  import { untrack } from 'svelte';
  import { app } from '#lib/client/app.svelte.ts';

  // 首頁：來源表單和分析紀錄，不打開任何一筆
  $effect(() => untrack(() => app.closeRun()));
</script>
