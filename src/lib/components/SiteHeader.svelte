<script lang="ts">
  import { getApp } from '#lib/client/context.ts';
  const app = getApp();

  // 每一頁最上面的細條：名字連到首頁；右邊是「首頁」和「設定」，現在這一頁的連結標成目前頁面。不顯示 Jev 連線狀態或執行模式
</script>

<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/">Debate Analyzer</a>
    <nav class="head-nav" aria-label="主要連結">
      <a href="/" aria-current={app.view === 'home' ? 'page' : undefined}>首頁</a>
      <a href="/settings" aria-current={app.view === 'settings' ? 'page' : undefined}>設定</a>
    </nav>
  </div>
</header>
