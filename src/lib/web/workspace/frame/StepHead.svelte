<script lang="ts">
  import type { Snippet } from 'svelte';
  import { getApp } from '../../context.ts';
  const app = getApp();

  // 每一步最上面都一樣：影片標題、步驟名稱，然後一張卡片放這一步的說明（輸入、結果、粗估）、所有按鈕和提示／錯誤。
  // 按鈕依步驟狀態由各步自己決定，這裡只排版
  let {
    title = '',
    name,
    info,
    actions,
    notes,
  }: { title?: string | null; name: string; info?: Snippet; actions?: Snippet; notes?: Snippet } = $props();
</script>

<div class="step-head">
  <div>
    <p class="crumb">{title || ''}</p>
    <h1>{name}</h1>
  </div>
</div>
<div class="card step-card">
  {#if info}<div class="step-info">{@render info()}</div>{/if}
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
  {#if notes}{@render notes()}{/if}
  {#if app.redoAsk}
    <!-- 重做前的確認（按鈕或步驟列的「重做」）：和這一步的其他提示放在同一張卡片 -->
    <div class="confirm" id="redo-ask" role="alertdialog" aria-label="重做這一步">
      <span>{app.redoAsk.text}</span>
      <button class="btn primary small" id="redo-ok" type="button" onclick={() => app.confirmRedo()}>繼續</button>
      <button class="btn small" id="redo-no" type="button" onclick={() => app.cancelRedo()}>取消</button>
    </div>
  {/if}
</div>
