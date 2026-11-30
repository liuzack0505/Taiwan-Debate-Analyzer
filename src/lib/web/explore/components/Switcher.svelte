<script lang="ts">
  import type { Snippet } from 'svelte';

  // 面板裡可以切換的一列：‹ 標題 ›。上一個、下一個在兩邊，標題在中間；切換是一個圈，所以按鈕不會停用。
  // 沒有可以切換的東西時（onPrev 沒給）只有標題
  let {
    id,
    prevLabel,
    nextLabel,
    onPrev,
    onNext,
    children,
  }: {
    /** 按鈕是 #{id}-prev、#{id}-next，標題是 #{id}-title */
    id: string;
    prevLabel: string;
    nextLabel: string;
    onPrev?: () => void;
    onNext?: () => void;
    children: Snippet;
  } = $props();
</script>

<div class="ep-switch" id="{id}-switch">
  {#if onPrev}<button type="button" class="ep-btn" id="{id}-prev" aria-label={prevLabel} onclick={onPrev}>‹</button>{:else}<span></span>{/if}
  <div class="sw-title" id="{id}-title" aria-live="polite">{@render children()}</div>
  {#if onNext}<button type="button" class="ep-btn" id="{id}-next" aria-label={nextLabel} onclick={onNext}>›</button>{:else}<span></span>{/if}
</div>

<style>
  .ep-switch { display: grid; grid-template-columns: 34px minmax(0, 1fr) 34px; align-items: center; gap: 4px; padding: 2px 8px 8px; }
  .sw-title { min-width: 0; display: flex; align-items: baseline; justify-content: center; gap: 8px; font-size: 15px; font-weight: 600; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sw-title :global(.count) { font-size: 13px; font-weight: 400; color: var(--muted); font-variant-numeric: tabular-nums; }
  .sw-title :global(.sw-sub) { overflow: hidden; text-overflow: ellipsis; }
  .sw-title :global(.dot) { align-self: center; }
</style>
