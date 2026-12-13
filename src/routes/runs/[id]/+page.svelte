<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { getApp } from '#lib/web/context.ts';
  import { parseStep, parseTab } from '#lib/web/util.ts';
  const app = getApp();

  let { data } = $props();
  $effect(() => {
    const { id, full } = data;
    untrack(() => app.openRun(id, full));
  });
  $effect(() => {
    app.stepPick = parseStep(page.url.searchParams.get('step'));
    app.resultsTab = parseTab(page.url.searchParams.get('tab'));
  });
</script>
