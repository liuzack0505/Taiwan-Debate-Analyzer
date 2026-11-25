<script lang="ts">
  import type { AttackItem } from '../../shared/attacks.ts';
  import { preview } from '../../shared/explore.ts';
  import { fmtTime } from '../../shared/segment.ts';
  import type { Label, Sentence } from '../../shared/types.ts';
  import type { Who } from '../../client/util.ts';
  import AttackMatrix from '../AttackMatrix.svelte';
  import Switcher from './Switcher.svelte';
  import { tapTwice } from '../../client/double-tap.ts';

  // 面板的「攻擊」模式：「攻擊誰」矩陣；點一格，面板換成這一格的攻擊（一次一句、上一句、下一句、回到表格），
  // 每一句附上回應它的單位（被攻擊的人連到這句攻擊的，任何類別，標出類別）。點攻擊句或回應，畫布就移到那裡
  let {
    sentences,
    labels,
    eff,
    L,
    cands,
    who,
    cell,
    items,
    index,
    focusId,
    open = true,
    onCell,
    onIndex,
    onBack,
    onUnit,
    onPlay = () => {},
  }: {
    sentences: Sentence[];
    labels: ReadonlyMap<string, Label>;
    eff: (id: string) => string | undefined;
    L: (kind: string, key: string) => string;
    cands: Who[];
    who: (id: string) => Who;
    /** 選了的格子（攻擊者、對象） */
    cell: { a: string; t: string } | null;
    /** 這一格的攻擊（依時間） */
    items: AttackItem[];
    index: number;
    focusId: string | null;
    open?: boolean;
    onCell: (a: string, t: string) => void;
    onIndex: (i: number) => void;
    onBack: () => void;
    onUnit: (id: string) => void;
    /** 連點兩下清單裡的一句：影片從那裡播 */
    onPlay?: (id: string) => void;
  } = $props();

  let item = $derived(cell ? items[index] : undefined);
  // 一格裡的攻擊是一個圈：最後一句的下一句是第一句
  const step = (by: number) => onIndex((((index + by) % items.length) + items.length) % items.length);
  const nameOf = (id: string) => {
    if (id === 'other_actor') return '非候選人';
    const w = who(id);
    return w.mod ? '主持人' : w.name || w.label;
  };
</script>

{#if cell}
  <Switcher id="attack" prevLabel="上一句攻擊" nextLabel="下一句攻擊" onPrev={items.length > 1 ? () => step(-1) : undefined} onNext={items.length > 1 ? () => step(1) : undefined}>
    <span class="sw-sub" id="attack-head">{nameOf(cell.a)} → {nameOf(cell.t)}</span> <span class="count" id="attack-count">{items.length ? `${index + 1} / ${items.length}` : ''}</span>
  </Switcher>
{:else}
  <Switcher id="attack" prevLabel="" nextLabel="">攻擊誰</Switcher>
{/if}
{#if open}
  <div class="ep-body" id="attack-body">
    {#if !cell}
      <div class="ep-matrix"><AttackMatrix {sentences} {labels} {eff} {cands} {who} selected={null} {onCell} /></div>
    {:else}
      <button type="button" class="ep-back" id="attack-back" onclick={onBack}>← 回到表格</button>
    {/if}
    {#if cell && item}
      <button type="button" class="ep-card atk" class:focus={focusId === item.attack.id} id="attack-current" data-attack={item.attack.id} data-attack-unit={item.attack.id} onclick={() => onUnit(item.attack.id)} ondblclick={() => onPlay(item.attack.id)} onpointerup={(e) => tapTwice(e, item.attack.id, () => onPlay(item.attack.id))}>
        <span class="ep-meta"><span class="dot" style="--c:{who(item.attack.speaker).color}"></span>{nameOf(item.attack.speaker)}・{fmtTime(item.attack.start)}</span>
        <span class="tx">{preview(item.attack.text, 80)}</span>
      </button>
      {#if item.replies.length}
        <p class="rh">回應</p>
        <ol class="ep-units" aria-label="回應">
          {#each item.replies as r (r.id)}
            <li>
              <button type="button" class="ep-unit" class:focus={focusId === r.id} data-attack-unit={r.id} onclick={() => onUnit(r.id)} ondblclick={() => onPlay(r.id)} onpointerup={(e) => tapTwice(e, r.id, () => onPlay(r.id))}>
                <span class="dot" style="--c:{who(r.speaker).color}"></span><span class="t">{fmtTime(r.start)}</span><span class="tx">{nameOf(r.speaker)}：{preview(r.text, 16)}</span>{#if eff(r.id)}<span class="cat" data-category={eff(r.id)}>{L('function', eff(r.id)!)}</span>{/if}
              </button>
            </li>
          {/each}
        </ol>
      {:else}<p class="ep-none" id="attack-no-reply">沒有找到回應。</p>{/if}
    {/if}
  </div>
{/if}

<style>
  .ep-matrix { margin-top: 12px; }
  .ep-matrix :global(.matrix-box) { padding: 6px 8px; box-shadow: none; background: color-mix(in srgb, var(--surface) 85%, transparent); }
  .ep-matrix :global(.matrix) { font-size: 14px; }
  .ep-matrix :global(.matrix th) { padding: 8px 6px; font-size: 13px; }
  .ep-matrix :global(.matrix-note) { margin: 8px 6px 0; font-size: 12px; color: var(--muted); }
  .atk { display: flex; flex-direction: column; gap: 4px; width: 100%; border: 0; text-align: left; color: var(--ink); cursor: pointer; font: inherit; }
  .atk.focus { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .atk .tx { font-size: 15px; line-height: 1.55; }
  .rh { margin: 8px 8px 2px; font-size: 12px; color: var(--muted); }
  .cat { flex: 0 0 auto; margin-left: 6px; font-size: 12px; color: var(--muted); }
</style>
