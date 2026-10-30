<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { app } from '#lib/client/app.svelte.ts';

  // 找不到或編號不對：不打開任何一筆，分析紀錄照樣列在下面
  $effect(() => untrack(() => app.closeRun()));
</script>

<p class="status error" role="alert" id="open-error">{page.error?.message ?? '發生錯誤'}。請從下面的分析紀錄選一筆。</p>
