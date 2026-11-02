<script lang="ts">
  import type { IndexEntry } from "../lib/data.ts";
  import PublicCard from "./PublicCard.svelte";

  // 公開首頁：標題、所有分析的卡片（最新的在前）、結尾的說明。index 是 null 代表清單讀不到
  let { index }: { index: IndexEntry[] | null } = $props();
</script>

<section class="hero">
  <h1>政見發表會逐句分析</h1>
  <p class="lede">一場發表會，一份簡潔報告</p>
</section>

<section class="wrap public-runs" id="runs" aria-labelledby="h-runs">
  <div class="runs-head">
    <h2 id="h-runs">所有分析</h2>
    {#if index}<span class="muted" id="runs-count">共 {index.length} 場</span
      >{/if}
  </div>
  {#if index === null}
    <p class="status error" id="index-error" role="alert">
      讀不到分析清單，請稍後再試。
    </p>
  {:else if !index.length}
    <p class="empty" id="runs-empty">還沒有發佈的分析。</p>
  {:else}
    <div class="tiles">
      {#each index as entry (entry.id)}<PublicCard {entry} />{/each}
    </div>
  {/if}
</section>

<footer class="wrap public-foot">
  <p>
    每一句話的分類由 Jev
    模型判斷，政見摘要由語言模型整理。模型可能判斷錯誤，請以實際內容為準。
  </p>
</footer>
