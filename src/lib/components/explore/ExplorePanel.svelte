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
  // 收起來只留標題列；內容自己決定收起時還留什麼（回應鏈留著第幾條和上一條、下一條）。
  // 手機（窄於 700 px）上是底部的抽屜：全寬、固定高度；收起來只露出把手、分頁和 ‹ › 那一列。點把手或往上、往下滑也可以展開、收起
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

  // 抽屜的把手：滑超過 24 px 依方向展開或收起，沒怎麼滑就是點一下（切換）
  let swipeFrom: number | null = null;
  function handleDown(e: PointerEvent) {
    swipeFrom = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); // 手指滑出把手也收得到放開
  }
  function handleUp(e: PointerEvent) {
    if (swipeFrom === null) return;
    const dy = e.clientY - swipeFrom;
    swipeFrom = null;
    open = Math.abs(dy) > 24 ? dy < 0 : !open;
  }
</script>

<section class="explore-panel" class:folded={!open} id="explore-panel" aria-label="探索">
  <!-- 手機的把手：鍵盤和讀螢幕的人用旁邊的收起按鈕，所以這裡藏起來 -->
  <div class="ep-handle" id="sheet-handle" aria-hidden="true" onpointerdown={handleDown} onpointerup={handleUp} onpointercancel={() => (swipeFrom = null)}><span></span></div>
  <div class="ep-head">
    <div class="ep-tabs" role="tablist" aria-label="模式">
      {#each MODES.filter((m) => m.id !== 'video' || video) as m (m.id)}
        <button type="button" role="tab" class="ep-tab" data-mode={m.id} aria-selected={mode === m.id} onclick={() => mode !== m.id && onMode(m.id)}>{m.label}</button>
      {/each}
    </div>
    <button type="button" class="icon-btn" id="panel-fold" aria-expanded={open} aria-controls="panel-body" aria-label={open ? '收起面板' : '展開面板'} onclick={() => (open = !open)}><span class="fold-ico" aria-hidden="true">▴</span></button>
  </div>
  {#if video}<div class="ep-video" class:gone={!open || mode !== 'video'}>{@render video()}</div>{/if}
  {@render children(open)}
</section>

<style>
  .explore-panel { position: absolute; top: 16px; left: 16px; z-index: 20; width: min(400px, calc(100% - 32px)); max-height: calc(100% - 32px); display: flex; flex-direction: column; background: color-mix(in srgb, var(--surface) 80%, transparent); backdrop-filter: saturate(160%) blur(16px); border: 1px solid color-mix(in srgb, var(--rule) 70%, transparent); border-radius: 22px; box-shadow: var(--shadow); }
  .ep-video { flex: 0 0 auto; padding: 0 12px 12px; }
  .ep-video.gone { display: none; }
  .ep-head { display: flex; align-items: center; gap: 4px; padding: 8px 8px 8px 10px; }
  .ep-tabs { flex: 1 1 auto; display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: color-mix(in srgb, var(--line) 70%, transparent); }
  .ep-tab { flex: 1 1 0; padding: 6px 4px; border: 0; border-radius: 999px; background: transparent; color: var(--muted); font-size: 14px; white-space: nowrap; cursor: pointer; }
  .ep-tab[aria-selected='true'] { background: var(--surface); color: var(--ink); font-weight: 600; box-shadow: var(--shadow-s); }
  .icon-btn { width: 36px; height: 36px; flex: 0 0 auto; border: 0; border-radius: 50%; background: transparent; color: var(--ink); font-size: 20px; line-height: 1; cursor: pointer; }
  .icon-btn:hover { background: color-mix(in srgb, var(--line) 80%, transparent); }
  /* 收起按鈕的箭頭：桌面上展開時朝上（往上收），收起時朝下；手機的抽屜相反 */
  .fold-ico { display: inline-block; transition: transform 0.2s; }
  .folded .fold-ico { transform: rotate(180deg); }
  .ep-handle { display: none; }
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
  /* 手機：底部的抽屜。全寬、固定高度（內容在裡面捲動），下面留 iPhone 的安全區域；收起來只有把手、分頁和 ‹ › 那一列 */
  @media (max-width: 699px) {
    .explore-panel { top: auto; left: 0; right: 0; bottom: 0; width: 100%; height: min(52%, 460px); max-height: none; padding-bottom: env(safe-area-inset-bottom, 0px); border-width: 1px 0 0; border-radius: 20px 20px 0 0; background: color-mix(in srgb, var(--surface) 94%, transparent); }
    .explore-panel.folded { height: auto; }
    .ep-handle { display: flex; justify-content: center; padding: 8px 0 2px; cursor: grab; touch-action: none; }
    .ep-handle span { width: 40px; height: 5px; border-radius: 3px; background: color-mix(in srgb, var(--muted) 45%, transparent); }
    .ep-head { padding-top: 2px; }
    .ep-tab { font-size: 13px; padding: 6px 2px; }
    .fold-ico { transform: rotate(180deg); }
    .folded .fold-ico { transform: none; }
  }
</style>
