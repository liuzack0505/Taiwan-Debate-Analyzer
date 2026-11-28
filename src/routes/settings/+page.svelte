<script lang="ts">
  import { untrack } from 'svelte';
  import { getApp } from '#lib/client/context.ts';
  import SettingsPage from '#lib/components/SettingsPage.svelte';
  const app = getApp();

  // 設定頁：不打開任何一筆分析
  $effect(() =>
    untrack(() => {
      app.closeRun();
      app.view = 'settings';
    })
  );
</script>

<svelte:head><title>設定 · Debate Analyzer</title></svelte:head>

<SettingsPage />
