<script lang="ts">
  import { preview, type ChainRow, type ChainVerdict, type TreeRow } from '../../shared/explore.ts';
  import type { Section } from '../../shared/exchanges.ts';
  import type { JudgmentValue } from '../../shared/label-edits.ts';
  import { ANSWERED_OPTIONS } from '../../shared/label-edits.ts';
  import { CHAIN_ROLE_LABELS, IMPLICIT_NOTE, VERDICT_ICONS } from '../../shared/labels.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import type { Sentence } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';
  import Exchanges from '../Exchanges.svelte';
  import Switcher from './Switcher.svelte';

  // 面板的「回應鏈」模式：一次只看一條鏈，上一條、下一條換；收起來還留著第幾條和上一條、下一條。
  // 上一條、下一條是一個圈：統計 → 第 1 條 → … → 最後一條 → 統計。
  // 還沒選鏈時（統計）是全部回應鏈的清單（點一條就跳過去）和交鋒表。選了鏈就是它的第一句和一棵樹：每個單位縮排在它回應的單位下面，
  // 前面是角色（問、答、追問、反駁），回答判斷放在回答那一列。可以修改時（給了 onUnlink 等）點一個回應單位（焦點）就出現「這不是回應」，
  // 判斷可以改，改過的標「已修改」，可以復原。只依傳進來的資料畫，不呼叫 API
  let {
    rows,
    analyzed,
    selectedId,
    units,
    tree = [],
    removed = [],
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
    onUnlink,
    onRestore,
    onVerdict,
    modelVerdict = () => null,
    verdictEdited = () => false,
    undo = null,
    onUndo = () => {},
  }: {
    rows: ChainRow[];
    /** 這份分析有沒有回應鏈的資料 */
    analyzed: boolean;
    selectedId: string | null;
    /** 選了的鏈的單位（依時間） */
    units: Sentence[];
    /** 選了的鏈排成的樹（chainTree） */
    tree?: TreeRow[];
    /** 使用者移出這條鏈的單位（unlinkedFrom） */
    removed?: Sentence[];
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
    /** 「這不是回應」：把這個單位的上層改成沒有。沒給就不能改 */
    onUnlink?: (id: string) => void;
    /** 復原：這個單位回應誰回到模型的答案 */
    onRestore?: (id: string) => void;
    /** 改回答判斷（鍵是「問題:候選人」） */
    onVerdict?: (key: string, answered: string) => void;
    /** 模型的回答判斷（沒有是 null） */
    modelVerdict?: (key: string) => string | null;
    /** 使用者改過這個回答判斷 */
    verdictEdited?: (key: string) => boolean;
    /** 剛剛移出鏈的單位：可以復原（那條鏈可能已經不在了） */
    undo?: { id: string; text: string } | null;
    onUndo?: () => void;
  } = $props();

  // 按了「這不是回應」那一列就不見了：焦點移到「復原」，鍵盤使用者可以馬上復原
  let undoBtn = $state<HTMLButtonElement | null>(null);
  $effect(() => {
    if (undo?.id && undoBtn) undoBtn.focus();
  });
  let at = $derived(rows.findIndex((r) => r.id === selectedId));
  let row = $derived(at >= 0 ? rows[at] : null);
  let byId = $derived(new Map(units.map((u) => [u.id, u])));
  let hasVerdicts = $derived(row ? row.verdicts.length > 0 : rows.some((r) => r.verdicts.length > 0));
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
  const counts = (vs: ChainVerdict[]) => ANSWERED_OPTIONS.map((a) => [a, vs.filter((v) => v.answered === a).length] as const).filter(([, n]) => n > 0);
  const summaryLabel = (vs: ChainVerdict[]) => counts(vs).map(([a, n]) => `${L('answered', a)} ${n}`).join('、');
</script>

{#snippet legend()}
  <p class="vd-legend" id="verdict-legend">
    {#each ANSWERED_OPTIONS as a (a)}<span class="lg"><i class="vd-ico" data-answered={a} aria-hidden="true">{VERDICT_ICONS[a]}</i>{L('answered', a)}</span>{/each}
    <span class="lg-note">{IMPLICIT_NOTE}</span>
  </p>
{/snippet}

{#snippet summary(vs: ChainVerdict[])}
  <span class="vd-sum" aria-label="回答判斷：{summaryLabel(vs)}">
    {#each counts(vs) as [a, n] (a)}<span class="vd-n" aria-hidden="true"><i class="vd-ico" data-answered={a}>{VERDICT_ICONS[a]}</i>{n}</span>{/each}
  </span>
{/snippet}

{#snippet verdict(v: ChainVerdict)}
  {@const model = modelVerdict(v.key)}
  {@const changed = verdictEdited(v.key)}
  <span class="vd-chip vd-edit" data-verdict-key={v.key} data-answered={v.answered}>
    <i class="vd-ico" data-answered={v.answered} aria-hidden="true">{VERDICT_ICONS[v.answered] ?? ''}</i>
    <span class="vd-who">{nameOf(v.cand)}</span>
    {#if onVerdict}
      <select class="vd-select" data-verdict={v.key} aria-label="{nameOf(v.cand)}有沒有回答這個問題" value={v.answered} onchange={(e) => onVerdict(v.key, e.currentTarget.value)}>
        {#each ANSWERED_OPTIONS as a (a)}<option value={a}>{L('answered', a)}{model === a && changed ? '（模型）' : ''}</option>{/each}
      </select>
    {:else}
      <span>{L('answered', v.answered)}</span>
    {/if}
  </span>
  {#if changed}<span class="edit-mark" data-verdict-edited={v.key}>已修改</span>{/if}
{/snippet}

<Switcher id="chain" prevLabel="上一條" nextLabel="下一條" onPrev={analyzed && rows.length ? () => go(-1) : undefined} onNext={analyzed && rows.length ? () => go(1) : undefined}>
  回應鏈 <span class="count" id="chain-count">{at >= 0 ? `${at + 1} / ${rows.length}` : `${rows.length} 條`}</span>
</Switcher>
{#if open}
  <div class="ep-body" id="chain-body">
    {#if undo}
      <p class="ep-undo" id="chain-undo" role="status">
        <span class="msg">已把「{preview(undo.text, 12)}」移出回應鏈。</span>
        <button type="button" class="tool" id="chain-undo-btn" bind:this={undoBtn} onclick={onUndo}>復原</button>
      </p>
    {/if}
    {#if !analyzed}
      <p class="ep-none" id="chains-none">這份分析沒有分析回應鏈。重新分析之後，這裡可以一條一條看提問、回答和追問連成的鏈。</p>
    {:else if !rows.length}
      <p class="ep-none">沒有互相回應的發言。</p>
    {:else if row}
      <div class="ep-card" id="chain-current" data-chain={row.id}>
        <p class="ep-meta"><span class="dot" style="--c:{who(row.speaker).color}"></span>{nameOf(row.speaker)}・{fmtTime(row.start)}<span class="size" data-size={row.size}>{row.size} 段</span></p>
        <p class="pv">{row.preview}</p>
        {#if row.verdicts.length}<p class="verdicts">{@render summary(row.verdicts)}</p>{/if}
      </div>
      {#if hasVerdicts}{@render legend()}{/if}
      {#if onUnlink}<p class="ep-hint" id="chain-edit-hint">點一句看它在逐字稿的哪裡；連錯了可以按「這不是回應」。</p>{/if}
      <ol class="ep-units tree" id="chain-tree" aria-label="這條鏈的單位：每一句縮排在它回應的那一句下面">
        {#each tree as r (r.id)}
          {@const u = byId.get(r.id)}
          {@const canUnlink = Boolean(r.parent && onUnlink && focusId === r.id)}
          {#if u}
            <li class="tr" data-tree-row={r.id} data-role={r.role} data-depth={r.depth} style="--d:{Math.min(r.depth, 4)}">
              <div class="tr-main">
                <span class="role" data-role={r.role} title={r.role === 'question' || r.role === 'start' ? '這條鏈的開頭' : `連到上一層的種類：${CHAIN_ROLE_LABELS[r.role]}`}>{CHAIN_ROLE_LABELS[r.role]}</span>
                <button type="button" class="ep-unit" class:focus={focusId === u.id} data-chain-unit={u.id} aria-label="{CHAIN_ROLE_LABELS[r.role]}：{nameOf(u.speaker)} {fmtTime(u.start)} {preview(u.text, 16)}" onclick={() => onUnit(u.id)} ondblclick={() => onPlay(u.id)}>
                  <span class="dot" style="--c:{who(u.speaker).color}"></span><span class="t">{fmtTime(u.start)}</span><span class="tx">{preview(u.text, 16)}</span>
                </button>
              </div>
              {#if r.verdicts.length || r.edited || canUnlink}
                <div class="tr-tools">
                  {#each r.verdicts as v (v.key)}{@render verdict(v)}{/each}
                  {#if r.edited}
                    <span class="edit-mark" data-link-edited={r.id}>已修改</span>
                    {#if onRestore}<button type="button" class="tool" data-restore={r.id} aria-label="復原：這一句回應誰回到模型的答案" onclick={() => onRestore(r.id)}>復原</button>{/if}
                  {/if}
                  {#if canUnlink && onUnlink}
                    <button type="button" class="tool" data-unlink={r.id} aria-label="這不是回應：把「{preview(u.text, 12)}」移出這條鏈" onclick={() => onUnlink(r.id)}>這不是回應</button>
                  {/if}
                </div>
              {/if}
            </li>
          {/if}
        {/each}
      </ol>
      {#if removed.length}
        <h3 class="ep-sub" id="chain-removed-head">你移出這條鏈的單位</h3>
        <ul class="ep-units" id="chain-removed" aria-labelledby="chain-removed-head">
          {#each removed as u (u.id)}
            <li class="tr removed" data-removed={u.id}>
              <div class="tr-main">
                <button type="button" class="ep-unit" data-removed-unit={u.id} onclick={() => onUnit(u.id)} ondblclick={() => onPlay(u.id)}>
                  <span class="dot" style="--c:{who(u.speaker).color}"></span><span class="t">{fmtTime(u.start)}</span><span class="tx">{preview(u.text, 14)}</span>
                </button>
                <span class="edit-mark">已修改</span>
                {#if onRestore}<button type="button" class="tool" data-restore={u.id} aria-label="復原：把「{preview(u.text, 12)}」放回這條鏈" onclick={() => onRestore(u.id)}>復原</button>{/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if !row && analyzed && rows.length}
      {#if hasVerdicts}{@render legend()}{/if}
      <ol class="chain-list" id="chain-list" aria-label="全部回應鏈">
        {#each rows as r, i (r.id)}
          <li>
            <button type="button" class="cl-row" data-chain-row={r.id} aria-label="第 {i + 1} 條：{nameOf(r.speaker)} {fmtTime(r.start)} {r.preview}，{r.size} 段{r.verdicts.length ? `，${summaryLabel(r.verdicts)}` : ''}" onclick={() => onSelect(r.id)}>
              <span class="cl-n">{i + 1}</span>
              <span class="dot" style="--c:{who(r.speaker).color}"></span>
              <span class="t">{fmtTime(r.start)}</span>
              <span class="tx">{preview(r.preview, 12)}</span>
              {#if r.verdicts.length}{@render summary(r.verdicts)}{/if}
              <span class="cl-size">{r.size} 段</span>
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
  .verdicts { margin-top: 8px !important; }
  .vd-sum { display: inline-flex; gap: 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
  .vd-n { display: inline-flex; align-items: baseline; gap: 2px; }
  .vd-legend { margin: 10px 4px 6px; display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: 12px; color: var(--muted); }
  .vd-legend .lg { display: inline-flex; align-items: center; gap: 4px; color: var(--ink); }
  .vd-legend .vd-ico { line-height: 1; }
  .ep-hint { margin: 2px 4px 6px; font-size: 12px; color: var(--muted); }
  .vd-legend .lg-note { flex-basis: 100%; }
  /* 樹：每一層往右縮一點（最多四層），左邊有一條細線連到上一層 */
  .tree { margin-top: 4px; }
  .tr { position: relative; margin-left: calc(var(--d, 0) * 16px); padding: 2px 0; }
  .tr[data-depth]:not([data-depth='0'])::before { content: ''; position: absolute; left: -9px; top: 0; bottom: 0; border-left: 1px solid var(--rule); }
  .tr-main { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .tr-main :global(.ep-unit) { flex: 1 1 auto; min-width: 0; min-height: 32px; }
  .role { flex: 0 0 auto; min-width: 34px; padding: 1px 6px; border-radius: 6px; background: var(--line); color: var(--ink); font-size: 12px; font-weight: 600; text-align: center; }
  .role[data-role='question'] { background: var(--accent-tint); }
  .tr-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 2px 0 6px 42px; }
  .vd-edit { position: relative; min-height: 32px; padding-right: 4px; }
  .vd-who { color: var(--muted); }
  .vd-select { appearance: none; -webkit-appearance: none; min-height: 28px; padding: 0 18px 0 2px; border: 0; background: transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%2362666f'/%3E%3C/svg%3E") no-repeat right 4px center; color: var(--ink); font: inherit; cursor: pointer; }
  .tool { min-height: 32px; padding: 0 10px; border: 1px solid var(--rule); border-radius: 999px; background: transparent; color: var(--accent); font-size: 12px; cursor: pointer; white-space: nowrap; }
  .tool:hover { background: color-mix(in srgb, var(--line) 70%, transparent); }
  .tr-tools [data-unlink] { margin-left: auto; }
  .ep-sub { margin: 14px 6px 4px; font-size: 13px; font-weight: 600; color: var(--muted); }
  .removed .tr-main { gap: 6px; }
  .removed :global(.ep-unit .tx) { text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--muted) 60%, transparent); }
  /* 復原的提示黏在面板本體的上面：捲到樹的下面按了「這不是回應」也看得到 */
  .ep-undo { position: sticky; top: 6px; z-index: 2; margin: 10px 0 0; padding: 6px 6px 6px 12px; display: flex; align-items: center; gap: 8px; border-radius: 12px; background: var(--accent-tint); box-shadow: 0 0 0 6px color-mix(in srgb, var(--surface) 92%, transparent); font-size: 13px; }
  .ep-undo .msg { flex: 1 1 auto; min-width: 0; }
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
