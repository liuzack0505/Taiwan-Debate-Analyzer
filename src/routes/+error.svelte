<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { getApp } from '#lib/client/context.ts';
  const app = getApp();

  // 找不到或編號不對：不打開任何一筆，連回首頁
  $effect(() => untrack(() => app.closeRun()));
</script>

<p class="status error" role="alert" id="open-error">{page.error?.message ?? '發生錯誤'}。<a href="/">回到首頁</a>選一筆分析，或重新開始。</p>
