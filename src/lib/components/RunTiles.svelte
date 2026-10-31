<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import RunTile from './RunTile.svelte';
</script>

<section class="runs" id="runs" aria-labelledby="runs-title">
  <div class="runs-head">
    <h2 id="runs-title">分析紀錄</h2>
    <button class="btn" id="runs-refresh" type="button" onclick={() => app.loadRuns()}>重新整理</button>
  </div>
  {#if !app.runs.length}
    <p class="empty" id="runs-empty">還沒有分析紀錄。貼上影片網址開始第一次分析。</p>
  {:else}
    <div class="tiles">
      {#each app.runs as run (run.id)}<RunTile {run} />{/each}
    </div>
  {/if}
</section>
