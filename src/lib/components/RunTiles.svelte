<script lang="ts">
  import { getApp } from '#lib/client/context.ts';
  import { groupByCollection, UNSORTED, UNSORTED_NAME } from '#lib/shared/collections.ts';
  import RunTile from './RunTile.svelte';
  import CollectionList from './CollectionList.svelte';
  const app = getApp();

  // 分析紀錄：左邊是分區，右邊是選到的那一區的卡片（新的在前）。選的分區不在了（被刪了）就看未歸類
  let groups = $derived(groupByCollection(app.catalog.collections, app.catalog.runs, { id: UNSORTED, name: UNSORTED_NAME, keepRest: true }));
  let group = $derived(groups.find((g) => g.id === app.catalog.collection) ?? groups[groups.length - 1]);
</script>

<section class="runs" id="runs" aria-labelledby="runs-title">
  <div class="runs-body">
    <CollectionList {groups} selected={group.id} />
    <div class="runs-main">
      <div class="runs-head">
        <h2 id="runs-title">{group.name}</h2>
        <button class="btn" id="runs-refresh" type="button" onclick={() => app.catalog.loadRuns()}>重新整理</button>
      </div>
      {#if !app.catalog.runs.length}
        <p class="empty" id="runs-empty">還沒有分析紀錄。貼上影片網址開始第一次分析。</p>
      {:else if !group.items.length}
        <p class="empty" id="runs-empty">{group.id === UNSORTED ? '沒有未歸類的分析。' : '這個分區還沒有分析。把分析卡片拖到左邊的分區名字上，就能移到這裡。'}</p>
      {:else}
        <div class="tiles" role="list">
          {#each group.items as run (run.id)}<RunTile {run} />{/each}
        </div>
      {/if}
    </div>
  </div>
</section>

<style>
  .runs-body { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 40px; align-items: start; }
  @media (max-width: 760px) { .runs-body { grid-template-columns: minmax(0, 1fr); gap: 24px; } }
</style>
