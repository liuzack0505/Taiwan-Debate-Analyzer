<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    id,
    prevLabel,
    nextLabel,
    onPrev,
    onNext,
    children,
  }: {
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
