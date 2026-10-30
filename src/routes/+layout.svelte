<script lang="ts">
  import '#lib/styles/app.css';
  import { onMount } from 'svelte';
  import { app } from '#lib/client/app.svelte.ts';
  import Workspace from '#lib/components/Workspace.svelte';

  let { children } = $props();
  onMount(() => void app.init());
</script>

<header class="masthead">
  <div class="wrap">
    <div class="mast-row">
      <h1>政見發表會<br />逐句分析</h1>
      <p id="mode" class={app.modeClass} aria-live="polite">{app.modeText}</p>
    </div>
    <p class="lede">貼上 YouTube 連結，把每位候選人說的話分成自我宣揚、攻擊、防禦，看誰質疑了誰，又怎麼回應。</p>
  </div>
</header>

<!-- 工作區放在版面裡：換網址（/ ↔ /runs/<id>）時播放器和狀態不會被重建；各頁只決定打開哪一筆 -->
<main class="wrap">
  {@render children()}
  <Workspace />
</main>

<footer class="wrap foot">
  <p>分類依據 Benoit 政治競選論述功能理論。結果是模型判斷，引用前請回到影片原段落確認。</p>
</footer>
