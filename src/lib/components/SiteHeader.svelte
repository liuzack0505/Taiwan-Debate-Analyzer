<script lang="ts">
  import { app } from '../client/app.svelte.ts';

  // 每一頁最上面的細條：名字連到首頁；不在首頁時多一個「首頁」連結。不顯示 Jev 連線狀態或執行模式
</script>

<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/">Debate Analyzer</a>
    {#if app.view !== 'home'}
      <nav class="head-nav" aria-label="主要連結"><a href="/">首頁</a></nav>
    {/if}
  </div>
</header>
