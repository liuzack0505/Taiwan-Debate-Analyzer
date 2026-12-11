<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getApp } from '#lib/web/context.ts';
  import { parseVideoId } from '#lib/rule/youtube.ts';
  const app = getApp();

  let url = $derived((page.url.searchParams.get('url') ?? '').trim());
  $effect(() => {
    const u = url;
    untrack(() => {
      if (!parseVideoId(u)) void goto('/', { replace: true });
      else app.startNew(u);
    });
  });
</script>
