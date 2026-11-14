<script lang="ts">
  import { preview, type ChainRow, type ChainVerdict, type TreeRow } from '../../shared/explore.ts';
  import type { Section } from '../../shared/exchanges.ts';
  import type { JudgmentValue } from '../../shared/label-edits.ts';
  import { ANSWERED_OPTIONS } from '../../shared/label-edits.ts';
  import { CHAIN_ROLE_LABELS, VERDICT_ICONS } from '../../shared/labels.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import type { Sentence } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';
  import Exchanges from '../Exchanges.svelte';
  import VerdictChip from '../VerdictChip.svelte';
  import VerdictLegend from '../VerdictLegend.svelte';
  import Switcher from './Switcher.svelte';

  // 面板的「討論點」模式：一次只看一個討論點（一條鏈），上一個、下一個換；收起來還留著第幾個和上一個、下一個。
  // ‹ › 換的是一組討論點：
  // - 沒有點單位（scope 是 null）：全部討論點，是一個圈：統計 → 第 1 個 → … → 最後一個 → 統計。
  // - 點了畫布上的一個單位（scope 是有它的討論點）：只在這幾個之間換，標「這個單位的討論點」；只有一個就沒有 ‹ ›。
  // 還沒選時（統計）是全部討論點的清單（點一個就跳過去）和交鋒表。選了就是標題和一棵樹：每個單位縮排在它回應的單位下面，
  // 前面是角色（問、發言、答、追問、反駁），回答判斷放在回答那一列。唯讀：修正在逐句分類的「討論點」分頁。只依傳進來的資料畫
  let {
    rows,
    analyzed,
    exchanges = analyzed,
    selectedId,
    scope = null,
    units,
    tree = [],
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
    /** 這份分析有沒有整理討論點 */
    analyzed: boolean;
    /** 這份分析有沒有回應的資料（交鋒表） */
    exchanges?: boolean;
    selectedId: string | null;
    /** 畫布上點的單位在的討論點；null 是沒有點單位（‹ › 換全部討論點） */
    scope?: string[] | null;
    /** 選了的討論點的單位（依時間） */
    units: Sentence[];
    /** 選了的討論點排成的樹（chainTree） */
    tree?: TreeRow[];
    focusId: string | null;
    who: (id: string) => Who;
    L: (kind: string, key: string) => string;
    /** 選一個討論點；null 是回到統計 */
    onSelect: (id: string | null) => void;
    onUnit: (id: string) => void;
    /** 連點兩下清單裡的一句：影片從那裡播 */
    onPlay?: (id: string) => void;
    /** 面板展開（收起來只留第幾個和上一個、下一個） */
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
  let byId = $derived(new Map(units.map((u) => [u.id, u])));
  let hasVerdicts = $derived(row ? row.verdicts.length > 0 : rows.some((r) => r.verdicts.length > 0));
  // 這個單位的討論點（選了的那個要在裡面才算）
  let inScope = $derived(scope && selectedId && scope.includes(selectedId) ? scope : null);
  let scopeAt = $derived(inScope ? inScope.indexOf(selectedId!) : -1);
  let canStep = $derived(analyzed && rows.length > 0 && (!inScope || inScope.length > 1));
  // 全部討論點的圈：0 是統計，1…n 是第幾個。這個單位的討論點：只在它們之間換
  const go = (by: number) => {
    if (inScope) {
      const n = inScope.length;
      return onSelect(inScope[(((scopeAt + by) % n) + n) % n]);
    }
    const n = rows.length + 1;
    const i = (((at + 1 + by) % n) + n) % n;
    onSelect(i === 0 ? null : rows[i - 1].id);
  };
  const nameOf = (id: string) => {
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
  const counts = (vs: ChainVerdict[]) => ANSWERED_OPTIONS.map((a) => [a, vs.filter((v) => v.answered === a).length] as const).filter(([, n]) => n > 0);
  const summaryLabel = (vs: ChainVerdict[]) => counts(vs).map(([a, n]) => `${L('answered', a)} ${n}`).join('、');
</script>

{#snippet summary(vs: ChainVerdict[])}
  <span class="vd-sum" aria-label="回答判斷：{summaryLabel(vs)}">
    {#each counts(vs) as [a, n] (a)}<span class="vd-n" aria-hidden="true"><i class="vd-ico" data-answered={a}>{VERDICT_ICONS[a]}</i>{n}</span>{/each}
  </span>
{/snippet}

<Switcher id="chain" prevLabel="上一個討論點" nextLabel="下一個討論點" onPrev={canStep ? () => go(-1) : undefined} onNext={canStep ? () => go(1) : undefined}>
  {#if inScope}
    <span id="chain-scope" data-scope={inScope.length}>這個單位的討論點</span>
    {#if inScope.length > 1}<span class="count" id="chain-count">{scopeAt + 1} / {inScope.length}</span>{/if}
  {:else}
    討論點 <span class="count" id="chain-count">{at >= 0 ? `${at + 1} / ${rows.length}` : `${rows.length} 個`}</span>
  {/if}
</Switcher>
{#if open}
  <div class="ep-body" id="chain-body">
    {#if !analyzed}
      <p class="ep-none" id="chains-none">這份分析沒有整理討論點。重做回應分析之後，這裡可以一個一個看候選人來回談的每一件事。</p>
    {:else if !rows.length}
      <p class="ep-none">沒有兩個人來回談的事。</p>
    {:else if row}
      <div class="ep-card" id="chain-current" data-chain={row.id}>
        <p class="pv" id="chain-name">{row.title}</p>
        <p class="ep-meta"><span class="dot" style="--c:{who(row.speaker).color}"></span>{nameOf(row.speaker)}・{fmtTime(row.start)}<span class="size" data-size={row.size}>{row.size} 段</span></p>
        {#if row.verdicts.length}<p class="verdicts">{@render summary(row.verdicts)}</p>{/if}
      </div>
      {#if hasVerdicts}<VerdictLegend {L} />{/if}
      <ol class="ep-units tree" id="chain-tree" aria-label="這個討論點的單位：每一句縮排在它回應的那一句下面">
        {#each tree as r (r.id)}
          {@const u = byId.get(r.id)}
          {#if u}
            <li class="tr" data-tree-row={r.id} data-role={r.role} data-depth={r.depth} style="--d:{Math.min(r.depth, 4)}">
              <div class="tr-main">
                <span class="role" data-role={r.role} title={r.parent ? `連到上一層的種類：${CHAIN_ROLE_LABELS[r.role]}` : '這個討論點裡沒有回應別的單位'}>{CHAIN_ROLE_LABELS[r.role]}</span>
                <button type="button" class="ep-unit" class:focus={focusId === u.id} data-chain-unit={u.id} aria-label="{CHAIN_ROLE_LABELS[r.role]}：{nameOf(u.speaker)} {fmtTime(u.start)} {preview(u.text, 16)}" onclick={() => onUnit(u.id)} ondblclick={() => onPlay(u.id)}>
                  <span class="dot" style="--c:{who(u.speaker).color}"></span><span class="t">{fmtTime(u.start)}</span><span class="tx">{preview(u.text, 16)}</span>
                </button>
              </div>
              {#if r.verdicts.length}
                <div class="tr-tools">
                  {#each r.verdicts as v (v.key)}<VerdictChip {v} name={nameOf(v.cand)} {L} />{/each}
                </div>
              {/if}
            </li>
          {/if}
        {/each}
      </ol>
    {/if}
    {#if !row && analyzed && rows.length}
      {#if hasVerdicts}<VerdictLegend {L} />{/if}
      <ol class="chain-list" id="chain-list" aria-label="全部討論點">
        {#each rows as r, i (r.id)}
          <li>
            <button type="button" class="cl-row" data-chain-row={r.id} aria-label="第 {i + 1} 個討論點：{r.title}，{nameOf(r.speaker)} {fmtTime(r.start)}，{r.size} 段{r.verdicts.length ? `，${summaryLabel(r.verdicts)}` : ''}" onclick={() => onSelect(r.id)}>
              <span class="cl-n">{i + 1}</span>
              <span class="dot" style="--c:{who(r.speaker).color}"></span>
              <span class="t">{fmtTime(r.start)}</span>
              <span class="tx">{r.title}</span>
              {#if r.verdicts.length}{@render summary(r.verdicts)}{/if}
              <span class="cl-size">{r.size} 段</span>
            </button>
          </li>
        {/each}
      </ol>
    {/if}
    {#if !row && exchanges}
      <div class="ep-exchanges"><Exchanges units={all} {judgmentKeys} {judgmentOf} {sections} {cands} {L} analyzed={exchanges} /></div>
    {/if}
  </div>
{/if}

<style>
  .size { margin-left: auto; }
  .pv { margin: 0 0 4px !important; font-size: 16px; font-weight: 600; line-height: 1.5; }
  .verdicts { margin-top: 8px !important; }
  .vd-sum { display: inline-flex; gap: 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
  .vd-n { display: inline-flex; align-items: baseline; gap: 2px; }
  /* 樹：每一層往右縮一點（最多四層），左邊有一條細線連到上一層 */
  .tree { margin-top: 4px; }
  .tr { position: relative; margin-left: calc(var(--d, 0) * 16px); padding: 2px 0; }
  .tr[data-depth]:not([data-depth='0'])::before { content: ''; position: absolute; left: -9px; top: 0; bottom: 0; border-left: 1px solid var(--rule); }
  .tr-main { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .tr-main :global(.ep-unit) { flex: 1 1 auto; min-width: 0; min-height: 32px; }
  .role { flex: 0 0 auto; min-width: 34px; padding: 1px 6px; border-radius: 6px; background: var(--line); color: var(--ink); font-size: 12px; font-weight: 600; text-align: center; }
  .role[data-role='question'] { background: var(--accent-tint); }
  .tr-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 2px 0 6px 42px; }
  .chain-list { list-style: none; margin: 4px 0 0; padding: 0 2px 0 0; max-height: min(42vh, 340px); overflow-y: auto; }
  .cl-row { width: 100%; min-height: 36px; display: flex; align-items: center; gap: 6px; padding: 4px 8px; border: 0; border-radius: 10px; background: transparent; color: var(--ink); font-size: 13px; text-align: left; cursor: pointer; }
  .cl-row:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .cl-n { min-width: 20px; color: var(--muted); font-size: 12px; text-align: right; font-variant-numeric: tabular-nums; }
  .cl-row .t { color: var(--muted); font-variant-numeric: tabular-nums; }
  .cl-row .tx { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cl-size { flex: 0 0 auto; color: var(--muted); font-size: 12px; }
  .ep-exchanges { margin-top: 8px; font-size: 13px; }
  .ep-exchanges :global(.sec) { margin: 0; padding: 0; }
  .ep-exchanges :global(h2) { margin: 8px 6px; font-size: 15px; }
  .ep-exchanges :global(.ex-table th), .ep-exchanges :global(.ex-table td) { padding: 6px; }
  .ep-exchanges :global(.ex-table th[scope='row']) { white-space: nowrap; }
</style>
