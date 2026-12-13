<script lang="ts">
  import { untrack } from 'svelte';
  import { getApp } from '#lib/web/context.ts';
  import SettingsPage from '#lib/web/setting/SettingsPage.svelte';
  const app = getApp();

  $effect(() =>
    untrack(() => {
      app.closeRun();
      app.view = 'settings';
    }),
  );
</script>

<svelte:head><title>設定 · Debate Analyzer</title></svelte:head>

<SettingsPage />
