<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getApp } from '#lib/client/context.ts';
  import { parseVideoId } from '#lib/shared/youtube.ts';
  const app = getApp();

  // 新的分析（第 1 步）：網址在 ?url=，還沒有紀錄；打開就自己找候選人，按「開始轉錄」才建立紀錄。沒有可用的網址就回首頁
  let url = $derived((page.url.searchParams.get('url') ?? '').trim());
  $effect(() => {
    const u = url;
    untrack(() => {
      if (!parseVideoId(u)) void goto('/', { replace: true });
      else app.startNew(u);
    });
  });
</script>
