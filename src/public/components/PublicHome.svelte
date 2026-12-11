<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { groupByCollection, OTHER, OTHER_NAME, type Collection } from '#lib/rule/collections.ts';
  import type { IndexEntry } from '../lib/data.ts';
  import PublicCard from './PublicCard.svelte';

  // 公開首頁：標題、分區（桌面在左邊，手機是一排可以橫向捲動的按鈕）、選到的分區的卡片（照標題排，筆畫順序）、結尾的說明。
  // 分區照本機排的順序；不在任何一區的分析在最後的「其他」。沒有分區就和以前一樣只有「所有分析」。
  // 選到的分區記在網址的 ?collection=（預先產生的頁面在瀏覽器打開後才讀網址）。index 是 null 代表清單讀不到
  let { index, collections = [] }: { index: IndexEntry[] | null; collections?: Collection[] } = $props();

  const byTitle = new Intl.Collator('zh-Hant-TW', { numeric: true }).compare;
  let sorted = $derived(index ? [...index].sort((a, b) => byTitle(a.title, b.title)) : null);
  let groups = $derived(
    sorted
      ? groupByCollection(collections, sorted, { id: OTHER, name: OTHER_NAME, keepRest: false }).filter(
          (g) => g.items.length,
        )
      : [],
  );
  let split = $derived(groups.some((g) => g.id !== OTHER)); // 有分區
  let picked = $state<string | null>(null);
  let group = $derived(split ? (groups.find((g) => g.id === picked) ?? groups[0]) : null);
  let shown = $derived(group ? group.items : (sorted ?? []));

  onMount(() => {
    picked = new URLSearchParams(location.search).get('collection');
  });
  function pick(id: string) {
    picked = id;
    void goto(`?collection=${encodeURIComponent(id)}`, { replace: true, shallow: true });
  }
</script>

<section class="hero">
  <h1>政見發表會逐句分析</h1>
  <p class="lede">一場發表會，一份簡潔報告</p>
</section>

<section class="wrap public-runs" class:split id="runs" aria-labelledby="h-runs">
  {#if split}
    <nav class="pub-colls" id="collections" aria-label="分區">
      {#each groups as g (g.id)}
        <button type="button" class="pub-coll" data-collection={g.id} aria-current={g.id === group?.id ? "true" : undefined} onclick={() => pick(g.id)}>
          <span class="pub-coll-name">{g.name}</span><span class="pub-coll-n">{g.items.length}</span>
        </button>
      {/each}
    </nav>
  {/if}
  <div class="pub-main">
    <div class="runs-head">
      <h2 id="h-runs">{group ? group.name : "所有分析"}</h2>
      {#if index}<span class="muted" id="runs-count">共 {shown.length} 場</span
        >{/if}
    </div>
    {#if index === null}
      <p class="status error" id="index-error" role="alert">
        讀不到分析清單，請稍後再試。
      </p>
    {:else if !shown.length}
      <p class="empty" id="runs-empty">還沒有發佈的分析。</p>
    {:else}
      <div class="tiles">
        {#each shown as entry (entry.id)}<PublicCard {entry} />{/each}
      </div>
    {/if}
  </div>
</section>

<footer class="wrap public-foot">
  <p>
    每一句話的分類由 Jev
    模型判斷，政見摘要由語言模型整理。模型可能判斷錯誤，請以實際內容為準。
  </p>
</footer>

<style>
  .public-runs.split { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 40px; align-items: start; }
  .pub-colls { position: sticky; top: 24px; display: flex; flex-direction: column; gap: 2px; }
  .pub-coll { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 0; border-radius: 10px; background: none; color: var(--ink); font: inherit; font-size: var(--fs-body); text-align: left; cursor: pointer; }
  .pub-coll:hover { background: color-mix(in srgb, var(--surface) 70%, transparent); }
  .pub-coll[aria-current="true"] { background: var(--surface); box-shadow: var(--shadow-s); font-weight: 600; }
  .pub-coll-name { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .pub-coll-n { flex: none; font-size: var(--fs-s); color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; }
  /* 手機：分區是一排可以橫向捲動的按鈕，放在卡片上面 */
  @media (max-width: 760px) {
    .public-runs.split { grid-template-columns: minmax(0, 1fr); gap: 20px; }
    .pub-colls { position: static; flex-direction: row; gap: 8px; overflow-x: auto; margin: 0 -16px; padding: 4px 16px; scrollbar-width: none; }
    .pub-colls::-webkit-scrollbar { display: none; }
    .pub-coll { flex: none; padding: 8px 14px; border: 1px solid var(--line); border-radius: 999px; font-size: var(--fs-m); white-space: nowrap; }
    .pub-coll-name { overflow-wrap: normal; }
    .pub-coll[aria-current="true"] { border-color: transparent; }
  }
</style>
