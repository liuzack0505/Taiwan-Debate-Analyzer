<script lang="ts">
  import { getApp } from './context.ts';
  const app = getApp();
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
