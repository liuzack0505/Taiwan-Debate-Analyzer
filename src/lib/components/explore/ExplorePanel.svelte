<script lang="ts" module>
  export type Mode = 'composition' | 'chains' | 'attacks' | 'conclusion' | 'video';
  export const MODES: { id: Mode; label: string }[] = [
    { id: 'composition', label: '發言組成' },
    { id: 'chains', label: '回應鏈' },
    { id: 'attacks', label: '攻擊' },
    { id: 'conclusion', label: '結論' },
    { id: 'video', label: '影片' },
  ];
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  // 探索頁左上角浮在畫布上的面板（半透明）：標題列是四個模式的分頁和收起按鈕，下面是目前模式的內容。
  // 收起來只留標題列；內容自己決定收起時還留什麼（回應鏈留著第幾條和上一條、下一條）
  let {
    mode,
    open = $bindable(true),
    onMode,
    video,
    children,
  }: {
    mode: Mode;
    /** 展開（收起來只留標題列） */
    open?: boolean;
    onMode: (m: Mode) => void;
    /** 影片分頁的內容：沒有影片就沒有這個分頁。換到別的分頁或收起面板時只藏起來（不拿掉，才不會重新載入、影片可以繼續播） */
    video?: Snippet;
    children: Snippet<[boolean]>;
  } = $props();
</script>

<section class="explore-panel" class:folded={!open} id="explore-panel" aria-label="探索">
  <div class="ep-head">
    <div class="ep-tabs" role="tablist" aria-label="模式">
      {#each MODES.filter((m) => m.id !== 'video' || video) as m (m.id)}
        <button type="button" role="tab" class="ep-tab" data-mode={m.id} aria-selected={mode === m.id} onclick={() => mode !== m.id && onMode(m.id)}>{m.label}</button>
      {/each}
    </div>
    <button type="button" class="icon-btn" id="panel-fold" aria-expanded={open} aria-controls="panel-body" aria-label={open ? '收起面板' : '展開面板'} onclick={() => (open = !open)}>{open ? '▴' : '▾'}</button>
  </div>
  {#if video}<div class="ep-video" class:gone={!open || mode !== 'video'}>{@render video()}</div>{/if}
  {@render children(open)}
</section>

<style>
  .explore-panel { position: absolute; top: 16px; left: 16px; z-index: 20; width: 400px; max-height: calc(100% - 32px); display: flex; flex-direction: column; background: color-mix(in srgb, var(--surface) 80%, transparent); backdrop-filter: saturate(160%) blur(16px); border: 1px solid color-mix(in srgb, var(--rule) 70%, transparent); border-radius: 22px; box-shadow: var(--shadow); }
  .ep-video { flex: 0 0 auto; padding: 0 12px 12px; }
  .ep-video.gone { display: none; }
  .ep-head { display: flex; align-items: center; gap: 4px; padding: 8px 8px 8px 10px; }
  .ep-tabs { flex: 1 1 auto; display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: color-mix(in srgb, var(--line) 70%, transparent); }
  .ep-tab { flex: 1 1 0; padding: 6px 4px; border: 0; border-radius: 999px; background: transparent; color: var(--muted); font-size: 14px; white-space: nowrap; cursor: pointer; }
  .ep-tab[aria-selected='true'] { background: var(--surface); color: var(--ink); font-weight: 600; box-shadow: var(--shadow-s); }
  .icon-btn { width: 36px; height: 36px; flex: 0 0 auto; border: 0; border-radius: 50%; background: transparent; color: var(--ink); font-size: 20px; line-height: 1; cursor: pointer; }
  .icon-btn:hover { background: color-mix(in srgb, var(--line) 80%, transparent); }
  /* 每個模式的內容：可以捲動的本體 */
  .explore-panel :global(.ep-body) { min-height: 0; overflow-y: auto; padding: 0 12px 12px; border-top: 1px solid color-mix(in srgb, var(--line) 80%, transparent); }
  .explore-panel :global(.ep-none) { margin: 12px 6px 4px; font-size: 14px; color: var(--muted); line-height: 1.7; }
  .explore-panel :global(.ep-bar) { display: flex; align-items: center; gap: 4px; padding: 2px 8px 8px 16px; }
  .explore-panel :global(.ep-bar .ep-title) { flex: 1 1 auto; min-width: 0; margin: 0; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .explore-panel :global(.ep-bar .count) { font-size: 13px; font-weight: 400; color: var(--muted); font-variant-numeric: tabular-nums; }
  .explore-panel :global(.ep-btn) { width: 34px; height: 34px; flex: 0 0 auto; border: 0; border-radius: 50%; background: transparent; color: var(--ink); font-size: 20px; line-height: 1; cursor: pointer; }
  .explore-panel :global(.ep-btn:hover:not(:disabled)) { background: color-mix(in srgb, var(--line) 80%, transparent); }
  .explore-panel :global(.ep-btn:disabled) { opacity: 0.35; cursor: default; }
  .explore-panel :global(.ep-back) { margin: 10px 0 0; padding: 5px 12px; border: 0; border-radius: 999px; background: transparent; color: var(--accent); font-size: 13px; cursor: pointer; }
  .explore-panel :global(.ep-back:hover) { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .explore-panel :global(.ep-unit) { width: 100%; display: flex; align-items: center; gap: 8px; padding: 7px 8px; border: 0; border-radius: 10px; background: transparent; font-size: 13px; text-align: left; cursor: pointer; color: var(--ink); }
  .explore-panel :global(.ep-unit:hover) { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .explore-panel :global(.ep-unit.focus) { background: color-mix(in srgb, var(--surface) 90%, transparent); box-shadow: inset 0 0 0 1.5px var(--accent); }
  .explore-panel :global(.ep-unit .t) { color: var(--muted); font-variant-numeric: tabular-nums; }
  .explore-panel :global(.ep-unit .tx) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .explore-panel :global(.ep-units) { list-style: none; margin: 0; padding: 0; }
  .explore-panel :global(.dot) { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex: 0 0 auto; }
  .explore-panel :global(.ep-card) { margin: 12px 0 8px; padding: 12px 14px; border-radius: 16px; background: color-mix(in srgb, var(--accent-tint) 75%, transparent); }
  .explore-panel :global(.ep-card p) { margin: 0; }
  .explore-panel :global(.ep-meta) { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
</style>
