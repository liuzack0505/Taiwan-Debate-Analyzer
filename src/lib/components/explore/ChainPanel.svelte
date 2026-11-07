<script lang="ts">
  import { preview, type ChainRow } from '../../shared/explore.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import type { Sentence } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';

  // 探索頁左上角浮在畫布上的回應鏈卡片（半透明）：一次只看一條鏈，上一條、下一條換；可以收起來只留標題列，再展開。
  // 卡片裡是這條鏈的第一句、幾段、回答判斷，和它的每個單位；點一個單位，畫布就移到那裡
  let {
    rows,
    analyzed,
    selectedId,
    units,
    focusId,
    who,
    L,
    onSelect,
    onUnit,
    open = $bindable(true),
  }: {
    rows: ChainRow[];
    /** 這份分析有沒有回應鏈的資料 */
    analyzed: boolean;
    selectedId: string | null;
    /** 選了的鏈的單位（依時間） */
    units: Sentence[];
    focusId: string | null;
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    onSelect: (id: string) => void;
    onUnit: (id: string) => void;
    /** 展開（收起來只留標題列） */
    open?: boolean;
  } = $props();

  let at = $derived(rows.findIndex((r) => r.id === selectedId));
  let row = $derived(at >= 0 ? rows[at] : null);
  const go = (by: number) => {
    if (!rows.length) return;
    const i = at < 0 ? (by > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, at + by));
    onSelect(rows[i].id);
  };
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
</script>

<section class="chain-panel" class:folded={!open} id="chain-panel" aria-label="回應鏈">
  <div class="cp-head">
    <h2>回應鏈 <span class="count" id="chain-count">{at >= 0 ? `${at + 1} / ${rows.length}` : `${rows.length} 條`}</span></h2>
    {#if analyzed && rows.length}
      <button type="button" class="icon-btn" id="chain-prev" aria-label="上一條" disabled={at === 0} onclick={() => go(-1)}>‹</button>
      <button type="button" class="icon-btn" id="chain-next" aria-label="下一條" disabled={at === rows.length - 1} onclick={() => go(1)}>›</button>
    {/if}
    <button type="button" class="icon-btn" id="chain-fold" aria-expanded={open} aria-controls="chain-body" aria-label={open ? '收起回應鏈' : '展開回應鏈'} onclick={() => (open = !open)}>{open ? '▴' : '▾'}</button>
  </div>
  {#if open}
    <div class="cp-body" id="chain-body">
      {#if !analyzed}
        <p class="cp-none" id="chains-none">這份分析沒有分析回應鏈。重新分析之後，這裡可以一條一條看提問、回答和追問連成的鏈。</p>
      {:else if !rows.length}
        <p class="cp-none">沒有互相回應的發言。</p>
      {:else if !row}
        <p class="cp-none" id="chain-hint">按 › 從第一條開始，或點文章裡有回應的發言。</p>
      {:else}
        <div class="cp-current" id="chain-current" data-chain={row.id}>
          <p class="meta"><span class="dot" style="--c:{who(row.speaker).color}"></span>{nameOf(row.speaker)}・{fmtTime(row.start)}<span class="size" data-size={row.size}>{row.size} 段</span></p>
          <p class="pv">{row.preview}</p>
          {#if row.verdicts.length}
            <p class="verdicts">{#each row.verdicts as v (v.cand)}<span class="vd" data-answered={v.answered}>{nameOf(v.cand)}：{L('answered', v.answered)}</span>{/each}</p>
          {/if}
        </div>
        <ol class="cp-units" aria-label="這條鏈的單位">
          {#each units as u (u.id)}
            <li>
              <button type="button" class="cp-unit" class:focus={focusId === u.id} data-chain-unit={u.id} onclick={() => onUnit(u.id)}>
                <span class="dot" style="--c:{who(u.speaker).color}"></span><span class="t">{fmtTime(u.start)}</span><span class="tx">{preview(u.display ?? u.text, 16)}</span>
              </button>
            </li>
          {/each}
        </ol>
      {/if}
    </div>
  {/if}
</section>

<style>
  .chain-panel { position: absolute; top: 16px; left: 16px; z-index: 20; width: 340px; max-height: calc(100% - 32px); display: flex; flex-direction: column; background: color-mix(in srgb, var(--surface) 78%, transparent); backdrop-filter: saturate(160%) blur(16px); border: 1px solid color-mix(in srgb, var(--rule) 70%, transparent); border-radius: 22px; box-shadow: var(--shadow); }
  .chain-panel.folded { width: auto; }
  .cp-head { display: flex; align-items: center; gap: 4px; padding: 10px 10px 10px 18px; }
  .cp-head h2 { flex: 1 1 auto; margin: 0 8px 0 0; font-size: 16px; white-space: nowrap; }
  .cp-head .count { font-size: 13px; font-weight: 400; color: var(--muted); font-variant-numeric: tabular-nums; }
  .icon-btn { width: 36px; height: 36px; flex: 0 0 auto; border: 0; border-radius: 50%; background: transparent; color: var(--ink); font-size: 20px; line-height: 1; cursor: pointer; }
  .icon-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--line) 80%, transparent); }
  .icon-btn:disabled { opacity: 0.35; cursor: default; }
  .cp-body { min-height: 0; overflow-y: auto; padding: 0 12px 12px; border-top: 1px solid color-mix(in srgb, var(--line) 80%, transparent); }
  .cp-none { margin: 12px 6px 4px; font-size: 14px; color: var(--muted); line-height: 1.7; }
  .cp-current { margin: 12px 0 8px; padding: 12px 14px; border-radius: 16px; background: color-mix(in srgb, var(--accent-tint) 75%, transparent); }
  .cp-current p { margin: 0; }
  .meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex: 0 0 auto; }
  .size { margin-left: auto; }
  .pv { margin-top: 4px !important; font-size: 15px; line-height: 1.55; }
  .verdicts { margin-top: 8px !important; display: flex; flex-wrap: wrap; gap: 4px; }
  .vd { font-size: 11px; padding: 1px 8px; border-radius: 999px; background: var(--other-tint); }
  .vd[data-answered='reply'] { background: var(--acclaim-tint); }
  .vd[data-answered='none'] { background: var(--attack-tint); }
  .vd[data-answered='implicit'] { background: var(--defense-tint); }
  .cp-units { list-style: none; margin: 0; padding: 0; }
  .cp-unit { width: 100%; display: flex; align-items: center; gap: 8px; padding: 7px 8px; border: 0; border-radius: 10px; background: transparent; font-size: 13px; text-align: left; cursor: pointer; color: var(--ink); }
  .cp-unit:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .cp-unit.focus { background: color-mix(in srgb, var(--surface) 90%, transparent); box-shadow: inset 0 0 0 1.5px var(--accent); }
  .cp-unit .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .cp-unit .tx { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
