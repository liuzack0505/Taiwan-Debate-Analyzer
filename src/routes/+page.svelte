<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { getApp } from '#lib/web/context.ts';
  import HomeForm from '#lib/web/main/HomeForm.svelte';
  import HowSteps from '#lib/web/main/HowSteps.svelte';
  import RunTiles from '#lib/web/main/RunTiles.svelte';
  const app = getApp();

  // 首頁：網址表單、五個步驟、分析紀錄的卡片（一次看一個分區），不打開任何一筆
  $effect(() =>
    untrack(() => {
      app.closeRun();
      void app.catalog.loadRuns();
    }),
  );
  $effect(() => {
    const q = page.url.searchParams.get('collection');
    untrack(() => app.catalog.openCollection(q));
  });
</script>

<HomeForm />
<HowSteps />
<RunTiles />
<p class="home-note">分析結果只存在這台電腦的 data 資料夾。轉錄、找候選人、把每一輪發言切成單位、找出每個單位在回應哪些話、把談同一件事的單位分成討論點和政見摘要會把必要的文字或音訊送到 OpenRouter。</p>
