<script lang="ts">
  import { preview, type ChainRow } from '../../shared/explore.ts';
  import type { Section } from '../../shared/exchanges.ts';
  import type { JudgmentValue } from '../../shared/label-edits.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import type { Sentence } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';
  import Exchanges from '../Exchanges.svelte';
  import Switcher from './Switcher.svelte';

  // 面板的「回應鏈」模式：一次只看一條鏈，上一條、下一條換；收起來還留著第幾條和上一條、下一條。
  // 上一條、下一條是一個圈：統計 → 第 1 條 → … → 最後一條 → 統計。
  // 還沒選鏈時（統計）說明怎麼開始，下面是交鋒表（被問的問題有沒有回答）。選了鏈就是它的第一句、幾段、回答判斷和每個單位；點一個單位，畫布就移到那裡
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
    onPlay = () => {},
    open = true,
    all = [],
    judgmentKeys = [],
    judgmentOf = () => null,
    sections = null,
    cands = [],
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
    /** 選一條鏈；null 是回到統計 */
    onSelect: (id: string | null) => void;
    onUnit: (id: string) => void;
    /** 連點兩下清單裡的一句：影片從那裡播 */
    onPlay?: (id: string) => void;
    /** 面板展開（收起來只留第幾條和上一條、下一條） */
    open?: boolean;
    /** 交鋒表用：全部的單位、判斷、段落、候選人 */
    all?: Sentence[];
    judgmentKeys?: string[];
    judgmentOf?: (key: string) => JudgmentValue | null;
    sections?: Section[] | null;
    cands?: Who[];
  } = $props();

  let at = $derived(rows.findIndex((r) => r.id === selectedId));
  let row = $derived(at >= 0 ? rows[at] : null);
  // 圈裡的位置：0 是統計，1…n 是第幾條鏈
  const go = (by: number) => {
    const n = rows.length + 1;
    const i = (((at + 1 + by) % n) + n) % n;
    onSelect(i === 0 ? null : rows[i - 1].id);
  };
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
</script>

<Switcher id="chain" prevLabel="上一條" nextLabel="下一條" onPrev={analyzed && rows.length ? () => go(-1) : undefined} onNext={analyzed && rows.length ? () => go(1) : undefined}>
  回應鏈 <span class="count" id="chain-count">{at >= 0 ? `${at + 1} / ${rows.length}` : `${rows.length} 條`}</span>
</Switcher>
{#if open}
  <div class="ep-body" id="chain-body">
    {#if !analyzed}
      <p class="ep-none" id="chains-none">這份分析沒有分析回應鏈。重新分析之後，這裡可以一條一條看提問、回答和追問連成的鏈。</p>
    {:else if !rows.length}
      <p class="ep-none">沒有互相回應的發言。</p>
    {:else if row}
      <div class="ep-card" id="chain-current" data-chain={row.id}>
        <p class="ep-meta"><span class="dot" style="--c:{who(row.speaker).color}"></span>{nameOf(row.speaker)}・{fmtTime(row.start)}<span class="size" data-size={row.size}>{row.size} 段</span></p>
        <p class="pv">{row.preview}</p>
        {#if row.verdicts.length}
          <p class="verdicts">{#each row.verdicts as v (v.cand)}<span class="vd" data-answered={v.answered}>{nameOf(v.cand)}：{L('answered', v.answered)}</span>{/each}</p>
        {/if}
      </div>
      <ol class="ep-units" aria-label="這條鏈的單位">
        {#each units as u (u.id)}
          <li>
            <button type="button" class="ep-unit" class:focus={focusId === u.id} data-chain-unit={u.id} onclick={() => onUnit(u.id)} ondblclick={() => onPlay(u.id)}>
              <span class="dot" style="--c:{who(u.speaker).color}"></span><span class="t">{fmtTime(u.start)}</span><span class="tx">{preview(u.display ?? u.text, 16)}</span>
            </button>
          </li>
        {/each}
      </ol>
    {/if}
    {#if !row && analyzed}
      <div class="ep-exchanges"><Exchanges units={all} {judgmentKeys} {judgmentOf} {sections} {cands} {L} {analyzed} /></div>
    {/if}
  </div>
{/if}

<style>
  .size { margin-left: auto; }
  .pv { margin-top: 4px !important; font-size: 15px; line-height: 1.55; }
  .verdicts { margin-top: 8px !important; display: flex; flex-wrap: wrap; gap: 4px; }
  .vd { font-size: 11px; padding: 1px 8px; border-radius: 999px; background: var(--other-tint); }
  .vd[data-answered='reply'] { background: var(--acclaim-tint); }
  .vd[data-answered='none'] { background: var(--attack-tint); }
  .vd[data-answered='implicit'] { background: var(--defense-tint); }
  .ep-exchanges { margin-top: 8px; font-size: 13px; }
  .ep-exchanges :global(.sec) { margin: 0; padding: 0; }
  .ep-exchanges :global(h2) { margin: 8px 6px; font-size: 15px; }
  .ep-exchanges :global(.ex-table th), .ep-exchanges :global(.ex-table td) { padding: 6px; }
</style>
